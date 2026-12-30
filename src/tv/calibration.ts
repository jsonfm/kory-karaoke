import { nearestOctave } from '../game/scoring';

const BEEPS = 6;
const BEEP_MS = 400;
const GAP_MS = 1000;
const LEAD_MS = 600;
const BEEP_MIDI = 81;
const MIN_BEEPS_HEARD = 4;
/** Quieter than this part of the beep's loudest moment is its echo in the room, which would move the center later. */
const ECHO_RATIO = 0.7;

export type VoiceFrame = { time: number; pitch: number | null; volume: number };

/** Plays the beeps and returns when each one starts, in performance.now() time. */
export function playBeeps(): { starts: number[]; done: Promise<void> } {
  const context = new AudioContext();
  const toNow = performance.now() - context.currentTime * 1000;
  const starts = Array.from({ length: BEEPS }, (_, i) => context.currentTime + (LEAD_MS + i * GAP_MS) / 1000);
  for (const start of starts) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((BEEP_MIDI - 69) / 12);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.5, start + 0.01);
    gain.gain.setValueAtTime(0.5, start + BEEP_MS / 1000 - 0.01);
    gain.gain.linearRampToValueAtTime(0, start + BEEP_MS / 1000);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + BEEP_MS / 1000);
  }
  const done = new Promise<void>((resolve) => setTimeout(resolve, LEAD_MS + BEEPS * GAP_MS)).then(() => context.close());
  return { starts: starts.map((start) => start * 1000 + toNow), done };
}

/**
 * Total delay from the TV sending a sound to the phone measuring it: speaker, air, microphone and detector.
 * Compares the center of each beep with the center of what was heard. Returns null if too few were heard.
 */
export function measureDelay(starts: number[], frames: VoiceFrame[]): number | null {
  const delays = starts.flatMap((start) => {
    const beep = frames.filter(
      ({ time, pitch }) =>
        time >= start && time < start + GAP_MS && pitch !== null && Math.abs(nearestOctave(pitch, BEEP_MIDI) - BEEP_MIDI) < 1,
    );
    const loudest = Math.max(...beep.map(({ volume }) => volume));
    const heard = beep.filter(({ volume }) => volume >= loudest * ECHO_RATIO);
    if (heard.length < 3) return [];
    return heard.reduce((sum, { time }) => sum + time, 0) / heard.length - (start + BEEP_MS / 2);
  });
  if (delays.length < MIN_BEEPS_HEARD) return null;
  delays.sort((a, b) => a - b);
  return Math.max(0, Math.round(delays[delays.length >> 1]));
}
