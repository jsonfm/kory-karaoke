import { expect, test } from 'vitest';
import { createOwnVoice } from './ownVoice';

/** Luis sings an E (64). Returns whether the note that Ana's phone hears counts as Ana's. */
function counts(ana: { rest: number; volume: number; pitch: number }) {
  const ownVoice = createOwnVoice();
  let note: number | null = null;
  for (let time = 0; time < 8000; time += 40) {
    const isRest = time < 4000;
    ownVoice.hear('luis', { time, pitch: 64, volume: isRest ? 0.02 : 0.2 }, isRest);
    note = ownVoice.hear('ana', { time: time + 15, pitch: ana.pitch, volume: isRest ? ana.rest : ana.volume }, isRest);
  }
  return note !== null;
}

test.each([
  ['its singer', { rest: 0.01, volume: 0.06, pitch: 64.2 }, true],
  ['another singer', { rest: 0.01, volume: 0.03, pitch: 64.2 }, false],
  ['its singer an octave below a louder one', { rest: 0.01, volume: 0.03, pitch: 52 }, true],
  ['its singer through a microphone that is not sensitive', { rest: 0.001, volume: 0.006, pitch: 64.2 }, true],
  ['the TV', { rest: 0.001, volume: 0.0015, pitch: 60 }, false],
  ['its singer, who also talked over the intro', { rest: 0.1, volume: 0.1, pitch: 60 }, true],
])('a phone that hears %s', (_, ana, expected) => {
  expect(counts(ana)).toBe(expected);
});

test('until the song has a rest, only the volume counts', () => {
  const ownVoice = createOwnVoice();
  expect(ownVoice.hear('ana', { time: 0, pitch: 64, volume: 0.1 }, false)).toBe(64);
  expect(ownVoice.hear('ana', { time: 40, pitch: 64, volume: 0.005 }, false)).toBeNull();
});
