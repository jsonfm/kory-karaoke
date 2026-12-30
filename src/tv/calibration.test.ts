import { expect, test } from 'vitest';
import { measureDelay } from './calibration';

test('measures the delay from the beeps and returns null if they were not heard', () => {
  const starts = [0, 1000, 2000, 3000, 4000, 5000];
  const frames = Array.from({ length: 160 }, (_, i) => i * 40).map((time) => ({
    time,
    pitch: starts.some((start) => time >= start + 180 && time < start + 580) ? 81 : null,
  }));
  expect(Math.abs(measureDelay(starts, frames)! - 180)).toBeLessThan(25);
  expect(measureDelay(starts, frames.map(({ time }) => ({ time, pitch: 50 })))).toBeNull();
});
