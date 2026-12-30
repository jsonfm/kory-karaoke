import { expect, test } from 'vitest';
import { createSongClock } from './songClock';

test('the song clock runs smoothly even when YouTube reports late and in jumps', () => {
  const clock = createSongClock();
  let previous = -1;
  for (let now = 0; now <= 10000; now += 16) {
    clock.update(now, Math.floor(now / 250) * 250, true);
    expect(clock.at(now)).toBeGreaterThanOrEqual(previous);
    previous = clock.at(now);
  }
  expect(Math.abs(previous - 10000)).toBeLessThan(30);
  clock.update(10016, 60000, true);
  expect(clock.at(10016)).toBe(60000);
});
