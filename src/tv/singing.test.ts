import { beforeEach, expect, test, vi } from 'vitest';
import { MAX_SINGERS } from '../shared/protocol';
import { COLORS, createSinging } from './singing';

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} }));

const colorsOf = (singing: ReturnType<typeof createSinging>) => singing.active().map(({ color }) => color);

test('people keep their color from one song to the next', () => {
  const singing = createSinging(() => undefined, (phoneId) => (phoneId === 'ana' ? COLORS[5] : COLORS[2]));
  singing.openMicrophone('ana');
  singing.start(null);
  expect(colorsOf(singing)).toEqual([COLORS[5]]);

  singing.closeMicrophone('ana');
  singing.openMicrophone('luis');
  singing.openMicrophone('ana');
  singing.start(null);
  expect(colorsOf(singing)).toEqual([COLORS[2], COLORS[5]]);
});

test('singers with the same color get different ones, and only MAX_SINGERS sing', () => {
  const singing = createSinging(() => undefined, () => COLORS[0]);
  for (let i = 0; i <= MAX_SINGERS; i++) singing.openMicrophone(`phone${i}`);
  expect(new Set(colorsOf(singing)).size).toBe(MAX_SINGERS);
  expect(singing.active()).toHaveLength(MAX_SINGERS);
});
