import { t } from '../shared/language';
import type { PitchHints } from './pitchHints';
import { parseVideoId } from './songs';

/** `chorus` is a line of a song without notes whose words were sung before. */
export type NoteKind = 'normal' | 'golden' | 'rap' | 'chorus' | 'freestyle';

export type Note = {
  /** Milliseconds from the start of the video. */
  start: number;
  end: number;
  /** Semitones from middle C, as in UltraStar. In a song without notes, a guess from pitchHints.ts. */
  pitch: number;
  text: string;
  kind: NoteKind;
};

export type Phrase = { start: number; end: number; notes: Note[] };
export type Chart = { title: string; artist: string; video: string | null; phrases: Phrase[]; hints?: PitchHints };

const KINDS: Record<string, NoteKind> = { ':': 'normal', '*': 'golden', R: 'rap', G: 'rap', F: 'freestyle' };
const NOTE = /^([:*RGF])\s*(-?\d+)\s+(\d+)\s+(-?\d+)(?: (.*))?$/;

/** Whether the song says which words to sing, but not which notes. */
export const isOnlyLyrics = (phrases: Phrase[]) =>
  phrases.every(({ notes }) => notes.every(({ kind }) => kind === 'rap' || kind === 'chorus'));

function markChoruses(phrases: Phrase[]) {
  const sung = new Set<string>();
  for (const { notes } of phrases) {
    const words = notes.map(({ text }) => text).join('').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (words && sung.has(words)) for (const note of notes) note.kind = 'chorus';
    sung.add(words);
  }
}

const decimal = (value: string | undefined) => Number((value ?? '').replace(',', '.'));

/** Parses an UltraStar file. Duets use only the first voice. */
export function parseChart(text: string): Chart {
  const headers = new Map<string, string>();
  const phrases: Phrase[] = [];
  let notes: Note[] = [];
  let relativeOffset = 0;

  const closePhrase = () => {
    if (notes.length) phrases.push({ start: notes[0].start, end: notes[notes.length - 1].end, notes });
    notes = [];
  };

  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const header = line.match(/^#([^:]+):(.*)$/);
    if (header) {
      headers.set(header[1].trim().toUpperCase(), header[2].trim());
      continue;
    }
    if (/^P\s*2/.test(line) || line.startsWith('E')) break;
    if (line.startsWith('-')) {
      closePhrase();
      const beats = line.slice(1).trim().split(/\s+/).map(Number);
      if (headers.get('RELATIVE')?.toUpperCase() === 'YES') relativeOffset += beats[beats.length - 1] || 0;
      continue;
    }
    const match = line.match(NOTE);
    if (!match) continue;
    const beat = 60000 / (decimal(headers.get('BPM')) * 4);
    const start = (decimal(headers.get('GAP')) || 0) + (Number(match[2]) + relativeOffset) * beat;
    notes.push({
      start,
      end: start + Math.max(1, Number(match[3])) * beat,
      pitch: Number(match[4]),
      text: (match[5] ?? '').replace(/~/g, ''),
      kind: KINDS[match[1]],
    });
  }
  closePhrase();

  if (!phrases.length || !Number.isFinite(phrases[0].start)) {
    throw new Error(t().imports.noNotes);
  }
  if (isOnlyLyrics(phrases)) markChoruses(phrases);
  return {
    title: headers.get('TITLE') ?? t().imports.untitled,
    artist: headers.get('ARTIST') ?? '',
    video: headers.get('VIDEO')?.match(/(?:^|[,\s])v=([\w-]{11})/)?.[1] ?? parseVideoId(headers.get('VIDEOURL') ?? ''),
    phrases,
  };
}
