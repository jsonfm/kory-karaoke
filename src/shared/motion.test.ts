import { beforeEach, expect, test, vi } from 'vitest';
import type { MotionLevel } from './motion';

vi.stubGlobal('localStorage', { getItem: () => null });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { createPacer } = await import('./motion');

let level: MotionLevel;
let now: number;
let frame: (now: number) => void;
beforeEach(() => {
  level = 'high';
  now = 0;
  frame = createPacer(() => level, (next) => (level = next));
});
const run = (seconds: number, interval: number) => {
  for (const end = now + seconds * 1000; now < end; now += interval) frame(now);
};

test('a smooth phone keeps every animation', () => {
  run(10, 16.7);
  expect(level).toBe('high');
});

test('a phone capped at 30 fps stays on medium', () => {
  run(20, 33.3);
  expect(level).toBe('medium');
});

test('a slow phone ends on low', () => {
  run(20, 60);
  expect(level).toBe('low');
});

test('a device that cannot draw in 3D ends on pictures', () => {
  run(20, 200);
  expect(level).toBe('pictures');
});

test('a device that runs smoothly again recovers every level', () => {
  run(5, 60);
  expect(level).toBe('low');
  run(300, 16.7);
  expect(level).toBe('high');
});

test('each attempt that fails makes the next one wait longer', () => {
  run(5, 60);
  const attempts: number[] = [];
  while (now < 600000) {
    run(1, level === 'low' ? 16.7 : 60);
    if (level === 'medium' && now - (attempts[attempts.length - 1] ?? -Infinity) > 5000) attempts.push(now);
  }
  const waits = attempts.slice(1).map((at, i) => at - attempts[i]);
  expect(waits.length).toBeGreaterThan(1);
  expect(waits).toEqual([...waits].sort((a, b) => a - b));
});

test('one slow second or a hidden page changes nothing', () => {
  run(3, 16.7);
  run(1, 60);
  run(3, 16.7);
  now += 30000;
  run(3, 16.7);
  expect(level).toBe('high');
});
