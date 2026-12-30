import { expect, test } from 'vitest';
import { measureDelay } from './calibration';

test('measures the delay from the beeps and returns null if they were not heard', () => {
  const starts = [0, 1000, 2000, 3000, 4000, 5000];
  const frames = Array.from({ length: 160 }, (_, i) => i * 40).map((time) => ({
    time,
    pitch: starts.some((start) => time >= start + 180 && time < start + 580) ? 81 : null,
    volume: 0.02,
  }));
  expect(Math.abs(measureDelay(starts, frames)! - 180)).toBeLessThan(25);
  expect(measureDelay(starts, frames.map(({ time }) => ({ time, pitch: 50, volume: 0.02 })))).toBeNull();
});

test('the echo of quiet beeps does not add delay', () => {
  const starts = [0, 1000, 2000, 3000, 4000, 5000];
  const frames = Array.from({ length: 160 }, (_, i) => i * 40).map((time) => {
    const since = (time - 180 + 1000) % 1000;
    return { time, pitch: 81, volume: 0.006 * (since < 400 ? 1 : 10 ** (-(since - 400) / 500)) };
  });
  expect(Math.abs(measureDelay(starts, frames)! - 180)).toBeLessThan(60);
});
