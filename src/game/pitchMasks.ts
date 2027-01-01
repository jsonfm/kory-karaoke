import type { Note } from './chart';

/** About four lines. Shorter blocks would give away the melody, and longer ones accept almost any note. */
const BLOCK_MS = 15000;
const DIGITS = 3;
/** A pitch class sung less than this share of a block is a passing note or a mistake in the chart. */
const MIN_SHARE = 0.05;
/** With fewer, they would be the melody itself. */
const MIN_CLASSES = 3;
const TOLERANCE = 0.6;

/** Semitones from one pitch to the nearest octave of the other. */
const distance = (pitch: number, other: number) => {
  const apart = (((pitch - other) % 12) + 12) % 12;
  return Math.min(apart, 12 - apart);
};

/**
 * The pitch classes sung in each block of a song, as three hexadecimal digits: one bit per note, from C.
 * Order, length and octave are lost on purpose, so the melody cannot be read back. 000 means the block accepts any note.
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

export type PitchBlock = { start: number; end: number; pitches: number[] };

/** Blocks that accept any note have no pitches. */
export const decodePitchMasks = (masks: string): PitchBlock[] =>
  (masks.match(/.{3}/g) ?? []).map((digits, i) => ({
    start: i * BLOCK_MS,
    end: (i + 1) * BLOCK_MS,
    pitches: Array.from({ length: 12 }, (_, pitch) => pitch).filter((pitch) => (parseInt(digits, 16) >> pitch) & 1),
  }));

/** Whether a voice sings one of the notes that the song uses around this time. True when nobody knows them. */
export function fitsSong(blocks: PitchBlock[], time: number, pitch: number) {
  const pitches = blocks[Math.floor(time / BLOCK_MS)]?.pitches ?? [];
  return !pitches.length || pitches.some((other) => distance(pitch, other) <= TOLERANCE);
}
