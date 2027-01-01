import type { VoiceFrame } from './calibration';
import { nearestOctave } from '../game/octaves';
import { STORAGE_KEYS } from '../shared/storageKeys';

/** Guess for a phone that has not sung yet: TV speaker plus microphone. */
const TYPICAL_MS = 180;
/** Below zero too, because the notes of a song may be a little late. */
const SHORTEST_MS = -200;
const STEP_MS = 20;
const CANDIDATES = Array.from({ length: 51 }, (_, i) => SHORTEST_MS + i * STEP_MS);
/** About six seconds of right notes. */
const ENOUGH_HITS = 150;
/** In a song without notes, lines started on time. They are far fewer than notes. */
const ENOUGH_ENTRIES = 12;
/** The best delay must beat any other this far from it, or the notes were too long or too alike to tell. */
const RIVAL_MS = 200;
/** In standard deviations of a count. */
const CLEAR_WIN = 2;
/** A smaller change is not worth saving. */
const SAVED_CHANGE_MS = 20;

/** The best candidate for these counts of right notes, or null while it is not clear. */
function bestDelay(hits: number[], enough: number) {
  const smooth = hits.map((count, i) => ((hits[i - 1] ?? count) + count + (hits[i + 1] ?? count)) / 3);
  const most = Math.max(...smooth);
  const best = CANDIDATES[smooth.indexOf(most)];
  const rival = Math.max(...smooth.filter((_, i) => Math.abs(CANDIDATES[i] - best) >= RIVAL_MS));
  if (most < enough || most - rival < CLEAR_WIN * Math.sqrt(most)) return null;
  // Long notes leave a flat top, and the delay is in its middle
  const top = CANDIDATES.filter((delay, i) => Math.abs(delay - best) < RIVAL_MS && smooth[i] >= most - Math.sqrt(most) / 2);
  return top.reduce((sum, delay) => sum + delay, 0) / top.length;
}

/**
 * Milliseconds from the TV playing a moment of the song to each phone hearing it sung.
 * Nobody has to measure them: it is the delay that makes the notes heard match the notes of the song.
 */
export function createDelays() {
  const delays: Record<string, number> = JSON.parse(localStorage.getItem(STORAGE_KEYS.microphoneDelays) ?? '{}');
  const save = () => localStorage.setItem(STORAGE_KEYS.microphoneDelays, JSON.stringify(delays));
  /** Right notes of each phone in this song, for every candidate. */
  const hits = new Map<string, number[]>();

  const of = (phoneId: string) => delays[phoneId] ?? TYPICAL_MS;

  /** Counts one more hit for the candidates that place `time` right, and keeps the best one once it is clear. */
  const count = (phoneId: string, time: number, isRight: (time: number) => boolean, enough: number) => {
    const counts = hits.get(phoneId) ?? CANDIDATES.map(() => 0);
    hits.set(phoneId, counts);
    CANDIDATES.forEach((delay, i) => {
      if (isRight(time - delay)) counts[i]++;
    });
    const delay = bestDelay(counts, enough);
    if (delay === null || Math.abs(delay - of(phoneId)) < SAVED_CHANGE_MS) return;
    delays[phoneId] = Math.round(delay);
    save();
  };

  return {
    of,

    /** `noteAt` gives the note, as a MIDI number, that the song asks for when the TV's clock says `time`, or null. */
    hear(phoneId: string, { time, pitch }: VoiceFrame, noteAt: (time: number) => number | null) {
      if (pitch === null) return;
      const isRight = (sungAt: number) => {
        const note = noteAt(sungAt);
        return note !== null && Math.abs(nearestOctave(pitch, note) - note) < 1;
      };
      count(phoneId, time, isRight, ENOUGH_HITS);
    },

    /** The voice came back from a silence. In a song without notes, that is how the start of a line sounds. */
    hearStart(phoneId: string, time: number, isLineStart: (time: number) => boolean) {
      count(phoneId, time, isLineStart, ENOUGH_ENTRIES);
    },

    /** Measured with the beeps. */
    set(phoneId: string, delay: number) {
      delays[phoneId] = delay;
      save();
    },

    /** Another song, or the same one with its notes moved. Keeps the delays. */
    restart: () => hits.clear(),
  };
}
