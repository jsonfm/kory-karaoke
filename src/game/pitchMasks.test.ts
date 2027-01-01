import { expect, test } from 'vitest';
import type { Note } from './chart';
import { decodePitchMasks, encodePitchMasks, fitsSong } from './pitchMasks';

const sing = (from: number, ...pitches: number[]): Note[] =>
  pitches.map((pitch, i) => ({ start: from + i * 500, end: from + i * 500 + 500, pitch, text: 'la', kind: 'normal' }));

test('a melody and the same one in another order and octave leave the same masks', () => {
  expect(encodePitchMasks(sing(0, 0, 4, 7), 0)).toBe('091');
  expect(encodePitchMasks(sing(3000, 19, 0, -8, 0), 0)).toBe('091');
});

test('a block with too few notes says nothing, because they would be the melody', () => {
  const masks = encodePitchMasks([...sing(0, 0, 4, 0), ...sing(15000, 0, 4, 7)], 0);
  expect(masks).toBe('000091');
  const blocks = decodePitchMasks(masks);
  expect(fitsSong(blocks, 1000, 1)).toBe(true);
  expect([0, 12.5, -8, 1.5, 10].map((pitch) => fitsSong(blocks, 16000, pitch))).toEqual([true, true, true, false, false]);
  expect(fitsSong(blocks, 99000, 1)).toBe(true);
});

test('the masks follow the time of the lyrics and not the one of the video', () => {
  expect(encodePitchMasks(sing(16000, 0, 4, 7), 5000)).toBe('091');
});
