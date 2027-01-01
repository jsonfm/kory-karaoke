import { beforeEach, expect, test, vi } from 'vitest';
import type { Chart } from '../game/chart';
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

test('phones get the points of the phrase being sung, and the results only those of judged phrases', () => {
  const chart: Chart = {
    title: '', artist: '', video: null,
    phrases: [{ start: 0, end: 4000, notes: [{ start: 0, end: 4000, pitch: 4, text: 'la', kind: 'normal' }] }],
  };
  let seconds = 0;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => seconds * 1000);
  const singing = createSinging(() => ({ time: seconds, advancing: true }), () => COLORS[0]);
  singing.openMicrophone('ana');
  singing.start(chart);
  for (; seconds < 2; seconds += 0.04) {
    singing.tick(seconds * 1000);
    singing.hear('ana', { time: seconds * 1000, pitch: 64, volume: 0.1 });
  }
  expect(singing.views()[0].score).toBeGreaterThan(0);
  expect(singing.views()[0].score).toBe(singing.live(seconds * 1000)[0].score);
  singing.finish();
  expect(singing.views()[0].score).toBe(0);
  now.mockRestore();
});

test('the TV tells apart a microphone that is open, silent, closed or not allowed', () => {
  let ms = 0;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => ms);
  const singing = createSinging(() => undefined, () => COLORS[0]);
  expect(singing.microphoneOf('ana')).toBe('closed');
  singing.closeMicrophone('ana', 'notAllowed');
  expect(singing.microphoneOf('ana')).toBe('notAllowed');

  singing.openMicrophone('ana');
  for (; ms < 5000; ms += 40) singing.hear('ana', { time: ms, pitch: null, volume: 0.0001 });
  expect(singing.microphoneOf('ana')).toBe('open');
  for (; ms < 10000; ms += 40) singing.hear('ana', { time: ms, pitch: null, volume: 0 });
  expect(singing.microphoneOf('ana')).toBe('silent');

  singing.closeMicrophone('ana');
  expect(singing.microphoneOf('ana')).toBe('closed');
  now.mockRestore();
});
