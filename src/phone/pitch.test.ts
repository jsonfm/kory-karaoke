import { expect, test } from 'vitest';
import { detectPitch } from './pitch';

const RATE = 48000;

function noise(gain: number) {
  let seed = 1;
  return Float32Array.from({ length: 2048 }, () => {
    seed = (seed * 16807) % 2147483647;
    return gain * (seed / 1073741823 - 1);
  });
}

/** Synthetic voice: weak fundamental and strong harmonics, the case where detectors miss the octave. */
function voice(midi: number, noiseGain = 0, rate = RATE) {
  const hz = 440 * 2 ** ((midi - 69) / 12);
  return noise(noiseGain).map((hiss, i) => {
    const tone = [0.35, 1, 0.7, 0.4, 0.25].reduce(
      (sum, gain, h) => sum + gain * Math.sin((2 * Math.PI * hz * (h + 1) * i) / rate + h),
      0,
    );
    return 0.08 * tone + hiss;
  });
}

test.each([43, 48, 55, 60, 67, 72, 79])('detects MIDI note %i, even with noise', (midi) => {
  expect(Math.abs(detectPitch(voice(midi), RATE)! - midi)).toBeLessThan(0.2);
  expect(Math.abs(detectPitch(voice(midi, 0.03), RATE)! - midi)).toBeLessThan(0.5);
});

test.each([16000, 24000])('detects high notes from a microphone at %i Hz', (rate) => {
  for (const midi of [77, 80, 82.5, 84]) expect(Math.abs(detectPitch(voice(midi, 0, rate), rate)! - midi)).toBeLessThan(0.2);
});

test('returns null for silence and noise', () => {
  expect(detectPitch(new Float32Array(2048), RATE)).toBeNull();
  expect(detectPitch(noise(0.3), RATE)).toBeNull();
});
