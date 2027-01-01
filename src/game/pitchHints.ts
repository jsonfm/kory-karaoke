import type { Chart, Note } from './chart';
import { nearestOctave } from './octaves';
import type { Song } from './songs';

/** About four lines. Shorter blocks would give away the melody, and longer ones accept almost any note. */
const BLOCK_MS = 15000;
const DIGITS = 3;
/** A pitch class sung less than this share of a block is a passing note or a mistake in the chart. */
const MIN_SHARE = 0.05;
/** With fewer, they would be the melody itself. */
const MIN_CLASSES = 3;
const TOLERANCE = 0.6;
const EVERY_PITCH = Array.from({ length: 12 }, (_, pitch) => pitch);
const LEVEL_MS = 2000;
/** In semitones: about four levels for a whole song. Finer ones would give away the melody. */
const LEVEL_STEP = 6;
/** Levels go below middle C, and each one is a single character. */
const LOWEST_LEVEL = -5;
const NO_LEVEL = '-';
/** The melody moves this far from its level. */
const REACH = 4.5;
/** Levels repeat more than real notes. Moving this share of the words that repeat one leaves as many flat as in a real melody. */
const MOVED_SHARE = 0.35;
/** More words in a row at the same height look broken. */
const LONGEST_FLAT = 3;
/** In semitones from the level. */
const MOVED_REACH = 3;

const distance = (pitch: number, other: number) => Math.abs(nearestOctave(pitch, other) - other);

/**
 * The pitch classes sung in each block of a song, as three hexadecimal digits: one bit per note, from C.
 * Order, length and octave are lost on purpose, so the melody cannot be read back. 000 means a block with too few notes to say.
 * `shift` is how many milliseconds the notes lag behind the lyrics.
 */
export function encodePitchMasks(notes: Note[], shift: number): string {
  const blocks: number[][] = [];
  for (const { start, end, pitch, kind } of notes) {
    if (kind !== 'normal' && kind !== 'golden') continue;
    const block = Math.floor((start - shift) / BLOCK_MS);
    if (block < 0) continue;
    while (blocks.length <= block) blocks.push(Array(12).fill(0));
    blocks[block][((pitch % 12) + 12) % 12] += end - start;
  }
  return blocks
    .map((lengths) => {
      const total = lengths.reduce((sum, length) => sum + length, 0);
      const classes = lengths.flatMap((length, pitch) => (length > 0 && length >= total * MIN_SHARE ? [pitch] : []));
      const mask = classes.length < MIN_CLASSES ? 0 : classes.reduce((bits, pitch) => bits | (1 << pitch), 0);
      return mask.toString(16).padStart(DIGITS, '0');
    })
    .join('');
}

/**
 * How high the singing is every two seconds, in steps of six semitones, or - when nobody sings.
 * It says when the voice goes up and down, but not to which note.
 */
export function encodePitchLevels(notes: Note[], shift: number): string {
  const steps: number[][] = [];
  for (const { start, end, pitch, kind } of notes) {
    if (kind !== 'normal' && kind !== 'golden') continue;
    for (let time = Math.max(0, start - shift); time < end - shift; time += 50) (steps[Math.floor(time / LEVEL_MS)] ??= []).push(pitch);
  }
  return Array.from(steps, (pitches) => {
    if (!pitches) return NO_LEVEL;
    const middle = pitches.sort((a, b) => a - b)[pitches.length >> 1];
    return Math.max(0, Math.round(middle / LEVEL_STEP) - LOWEST_LEVEL).toString(36);
  }).join('');
}

/** Blocks that say nothing have no pitches. `levels` are in semitones from middle C. */
export type PitchHints = { blocks: number[][]; levels: number[] };

export function decodePitchHints({ masks, levels }: NonNullable<Song['pitch_hints']>): PitchHints {
  // A silence keeps the level before it, and the first one takes the level that comes next
  const filled = levels.replace(/^-+/, (silence) => levels[silence.length].repeat(silence.length)).replace(/(.)(-+)/g, (_, level, silence) => level.repeat(silence.length + 1));
  return {
    blocks: (masks.match(/.{3}/g) ?? []).map((digits) => EVERY_PITCH.filter((pitch) => (parseInt(digits, 16) >> pitch) & 1)),
    levels: [...filled].map((level) => (parseInt(level, 36) + LOWEST_LEVEL) * LEVEL_STEP),
  };
}

const pitchesAt = ({ blocks }: PitchHints, time: number) => blocks[Math.floor(time / BLOCK_MS)] ?? [];
const levelAt = ({ levels }: PitchHints, time: number) => levels[Math.min(levels.length - 1, Math.floor(time / LEVEL_MS))];

/** From 0 to 1, and always the same for a number, so every screen and every turn draw the same bars. */
function scatter(seed: number) {
  const mixed = Math.imul(seed ^ (seed >>> 15), 2654435761);
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 2 ** 32;
}

/**
 * Gives each word of a song without notes a height to draw: a note that the song uses, close to the level of its time.
 * Some of the ups and downs are made up, so they never count for the score.
 */
export function withPitchHints(chart: Chart, encoded: NonNullable<Song['pitch_hints']>): Chart {
  const hints = decodePitchHints(encoded);
  for (const { notes } of chart.phrases) {
    let usual = NaN;
    let flat = 0;
    notes.forEach((note, i) => {
      const time = (note.start + note.end) / 2;
      const level = levelAt(hints, time);
      const apart = (pitch: number) => Math.abs(pitch - level);
      const known = pitchesAt(hints, time);
      const nearby = (known.length ? known : EVERY_PITCH).map((pitch) => nearestOctave(pitch, level)).sort((a, b) => apart(a) - apart(b));
      const [closest] = nearby;
      const before = notes[i - 1]?.pitch;
      const repeats = closest === usual;
      usual = closest;
      const others = nearby.filter((pitch) => apart(pitch) <= MOVED_REACH && pitch !== before);
      const draw = scatter(Math.round(note.start));
      const moves = (draw < MOVED_SHARE || flat >= LONGEST_FLAT) && others.length > 0;
      if (!repeats) note.pitch = closest;
      else note.pitch = moves ? others[Math.floor(((draw / MOVED_SHARE) % 1) * others.length)] : before;
      flat = note.pitch === before ? flat + 1 : 1;
    });
  }
  return { ...chart, hints };
}

/** Whether a voice sings a note that the song uses around this time, at about its height. */
export function fitsHints(hints: PitchHints, time: number, pitch: number) {
  const pitches = pitchesAt(hints, time);
  return distance(pitch, levelAt(hints, time)) <= REACH && (!pitches.length || pitches.some((other) => distance(pitch, other) <= TOLERANCE));
}
