import { beforeEach, expect, test, vi } from 'vitest';
import { createDelays } from './delays';

let saved: string | null;
beforeEach(() => {
  saved = null;
  vi.stubGlobal('localStorage', { getItem: () => saved, setItem: (_: string, value: string) => (saved = value) });
});

/** Half-second notes that go up and down, with a rest after every four. */
const melody = (time: number) => {
  const beat = Math.floor(time / 500);
  return time < 0 || beat % 5 === 4 ? null : 60 + ((beat * 7) % 11);
};

/** Someone sings `song` for `seconds`, and the TV hears it `delay` ms late. */
function sing(delays: ReturnType<typeof createDelays>, delay: number, seconds: number, song: typeof melody) {
  for (let time = 0; time < seconds * 1000; time += 40) {
    delays.hear('ana', { time: time + delay, pitch: song(time), volume: 0.1 }, song);
  }
}

test.each([60, 300, 420])('deduces a delay of %i ms from what is sung, and keeps it for the next time', (delay) => {
  const delays = createDelays();
  sing(delays, delay, 20, melody);
  expect(Math.abs(delays.of('ana') - delay)).toBeLessThanOrEqual(20);
  expect(createDelays().of('ana')).toBe(delays.of('ana'));
});

test('does not guess from a few notes, or from a note that never changes', () => {
  const delays = createDelays();
  const usual = delays.of('ana');
  sing(delays, 400, 4, melody);
  expect(delays.of('ana')).toBe(usual);
  delays.restart();
  sing(delays, 400, 30, () => 64);
  expect(delays.of('ana')).toBe(usual);
});

test.each([60, 420])('deduces a delay of %i ms from the starts of the lines when the song has no notes', (delay) => {
  const delays = createDelays();
  const starts = Array.from({ length: 30 }, (_, i) => i * 3000 + ((i * 7) % 5) * 200);
  const isLineStart = (time: number) => starts.some((start) => Math.abs(time - start) <= 100);
  starts.forEach((start, i) => {
    delays.hearStart('ana', start + delay + ((i % 5) - 2) * 40, isLineStart);
    // A breath in the middle of the line
    delays.hearStart('ana', start + delay + 900 + ((i * 37) % 11) * 100, isLineStart);
  });
  expect(Math.abs(delays.of('ana') - delay)).toBeLessThanOrEqual(40);
});
