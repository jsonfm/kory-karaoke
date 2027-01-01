import { createEffect, on } from 'solid-js';
import type { Moment } from './band/acting';
import Band from './band/Band';
import { characterOf } from './band/characters';
import type { Framing } from './band/stage';
import { motion } from './motion';
import type { Singer } from './protocol';

/** One frame of a voice. `level` goes from 0 to 1, and `pitch` is a MIDI note. */
export type Heard = { level: number; pitch: number | null };

export const INK = '#191430';
/** The power. */
export const GOLD = '#ffd23f';
/** The microphone's frame rate: each ring moves out by one step per frame heard. */
const RING_MS = 40;
const RINGS = 28;
/** Room noise stays below this level. */
const QUIET = 0.3;
const LOUD = 0.9;
const LONG_NOTE_MS = 900;
const RATING_MS = 1400;

export const WHOLE: Framing = { columns: 1, rows: 1, width: 3.8, height: 4.6, bottom: 0, floor: 0.12 };
/** From the waist up, as if it rose from the lower edge. */
export const BUST: Framing = { columns: 1, rows: 1, width: 2.9, height: 3.6, bottom: 0.75, floor: 0 };

const strength = (level: number) => Math.min(1, Math.max(0, (level - QUIET) / (LOUD - QUIET)));

/** The singer that lends its body to a person: a microphone. The mouth follows the volume, the body stretches with the high notes, and gold fills the head with power. */
export default function Kory(props: { heard: () => Heard; me: Singer | null; color: string; asleep: boolean; framing?: Framing }) {
  let history: number[] = [];
  let heardAt = 0;
  let noteSince = Infinity;
  /** Middle of this voice, so a low voice and a high one move it the same. */
  let usualPitch: number | null = null;
  let ratedUntil = 0;

  createEffect(() => {
    const { level, pitch } = props.heard();
    heardAt = performance.now();
    history = [strength(level) * (pitch === null ? -1 : 1), ...history.slice(0, RINGS - 1)];
    if (pitch === null) noteSince = Infinity;
    else {
      noteSince = Math.min(noteSince, heardAt);
      usualPitch = usualPitch === null ? pitch : usualPitch + (pitch - usualPitch) * 0.01;
    }
  });
  createEffect(on(() => props.me?.judged, () => (ratedUntil = performance.now() + RATING_MS), { defer: true }));

  const live = (now: number): Moment => {
    const { level, pitch } = props.heard();
    const { me, asleep } = props;
    const powered = me?.powered ?? false;
    return {
      loud: strength(level),
      singing: pitch !== null,
      longNote: now - noteSince > LONG_NOTE_MS,
      reach: pitch === null || usualPitch === null ? 0 : Math.tanh((pitch - usualPitch) / 6),
      rating: now < ratedUntil ? (me?.rating ?? null) : null,
      powered,
      ready: me?.energy === 1 && !asleep,
      asleep,
      energy: powered ? 1 : (me?.energy ?? 0),
    };
  };

  return (
    <Band
      class="kory"
      framing={props.framing ?? WHOLE}
      actors={[{ key: props.color, character: characterOf(props.color), live, still: motion() === 'low' }]}
      rings={(now) => ({ heard: history, glide: Math.min(1, (now - heardAt) / RING_MS), color: props.me?.powered ? GOLD : props.color })}
    />
  );
}
