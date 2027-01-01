import { expect, test } from 'vitest';
import type { Chart, Note } from './chart';
import { decodePitchHints, encodePitchLevels, encodePitchMasks, fitsHints, withPitchHints } from './pitchHints';

const sing = (from: number, ...pitches: number[]): Note[] =>
  pitches.map((pitch, i) => ({ start: from + i * 500, end: from + i * 500 + 500, pitch, text: 'la', kind: 'normal' }));

test('a melody and the same one in another order and octave leave the same masks', () => {
  expect(encodePitchMasks(sing(0, 0, 4, 7), 0)).toBe('091');
  expect(encodePitchMasks(sing(3000, 19, 0, -8, 0), 0)).toBe('091');
});

test('a block with too few notes says nothing, because they would be the melody', () => {
  const masks = encodePitchMasks([...sing(0, 0, 4, 0), ...sing(15000, 0, 4, 7)], 0);
  expect(masks).toBe('000091');
  const hints = decodePitchHints({ masks, levels: '6' });
  const fits = (time: number) => (pitch: number) => fitsHints(hints, time, pitch);
  expect([3, 0].map(fits(1000))).toEqual([true, false]);
  expect([4, 16.5, -5, 5, 2].map(fits(16000))).toEqual([true, true, true, false, false]);
  expect(fits(99000)(3)).toBe(true);
});

test('the masks follow the time of the lyrics and not the one of the video', () => {
  expect(encodePitchMasks(sing(16000, 0, 4, 7), 5000)).toBe('091');
});

test('the levels say when the voice goes up and down, but not its notes', () => {
  expect(encodePitchLevels([...sing(0, 0, 1), ...sing(4000, 11, 13)], 0)).toBe('5-7');
});

const song = (words: number): Chart => ({ title: '', artist: '', video: null, phrases: [{ start: 0, end: words * 500, notes: sing(0, ...Array(words).fill(0)) }] });
const heights = (chart: Chart) => chart.phrases[0].notes.map(({ pitch }) => pitch);

test('words go up when the level does, to notes that the song uses', () => {
  const [low, high] = [heights(withPitchHints(song(8), { masks: '091', levels: '57' })).slice(0, 4), heights(withPitchHints(song(8), { masks: '091', levels: '57' })).slice(4)];
  expect(low.every((pitch) => pitch === 0)).toBe(true);
  expect(high.every((pitch) => pitch === 12)).toBe(true);
});

test('a long level never leaves more than three words in a row at the same height, and always moves the same ones', () => {
  const moved = heights(withPitchHints(song(40), { masks: 'ad5'.repeat(2), levels: '5'.repeat(10) }));
  expect(moved.some((pitch, i) => i > 2 && moved.slice(i - 3, i).every((other) => other === pitch))).toBe(false);
  expect(moved.every((pitch) => Math.abs(pitch) <= 3)).toBe(true);
  expect(heights(withPitchHints(song(40), { masks: 'ad5'.repeat(2), levels: '5'.repeat(10) }))).toEqual(moved);
});
