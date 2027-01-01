import type { Chart, Note, NoteKind, Phrase } from './chart';

export type Rating = 'perfect' | 'good' | 'miss';
/** Song milliseconds and semitones from middle C, like the notes. */
export type VoicePoint = { time: number; pitch: number; hit: boolean };

const BASE_POINTS = 10000;
const WEIGHT: Record<NoteKind, number> = { normal: 1, golden: 2, rap: 0.5, freestyle: 0 };
const TOLERANCE = 1.2;
const MIDDLE_C = 60;
/** Nobody fills a note end to end: this share already counts as complete. */
const FULL_NOTE = 0.8;
const PERFECT = 0.8;
const GOOD = 0.45;
const PHRASES_PER_STEP = 2;
const MAX_MULTIPLIER = 4;
const COMEBACK_GAP = 0.85;
const COMEBACK_BONUS = 1.25;
export const POWER_MS = 10000;
const POWER_BONUS = 2;
/** Half of the song's golden notes fill the power once. */
const GOLDEN_SHARE_TO_FILL = 0.5;
const PERFECT_ENERGY = 0.04;
const MAX_FRAME_MS = 80;
const TRACE_MS = 3000;
const JUMP_BACK_MS = 250;
const JUMP_AHEAD_MS = 1500;
/** Time to take a breath when resuming. */
const RESUME_LEAD_MS = 2000;
/** Below 1, so an average singer gets a grade worth celebrating: half of the perfect score is a 76. */
const GRADE_CURVE = 0.4;
/** Voice frames over the notes, about 4 seconds. With less, the microphone failed and not the singer. */
const HEARD_FRAMES = 100;
/** Nobody starts or ends a note exactly on time. */
const REST_MARGIN_MS = 500;
/** Wait for the last data from the phones. */
export const PHRASE_GRACE_MS = 450;

const noteWeight = (note: Note) => (note.end - note.start) * WEIGHT[note.kind];
const phraseWeight = (phrase: Phrase) => phrase.notes.reduce((sum, note) => sum + noteWeight(note), 0);
const multiplierOf = (streak: number) => Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / PHRASES_PER_STEP));

/** Moves the sung pitch to the note's octave: low and high voices count the same. */
export function nearestOctave(pitch: number, target: number) {
  return pitch - 12 * Math.round((pitch - target) / 12);
}

export type Performance = {
  score: number;
  streak: number;
  multiplier: number;
  rating: Rating | null;
  comeback: boolean;
  /** From 0 to 1. The power can be used when full. */
  energy: number;
  /** Song time when the last power started. */
  poweredFrom: number;
  stats: {
    bestStreak: number;
    comebacks: number;
    powers: number;
    goldenMs: number;
    hits: number;
    strays: number;
    /** Total semitones off target across all hits. */
    deviation: number;
  };
  trace: VoicePoint[];
  /** Stretches of each note that were hit. */
  hits: Map<Note, [number, number][]>;
  lastTime: number;
};

export const newPerformance = (): Performance => ({
  score: 0,
  streak: 0,
  multiplier: 1,
  rating: null,
  comeback: false,
  energy: 0,
  poweredFrom: -Infinity,
  stats: { bestStreak: 0, comebacks: 0, powers: 0, goldenMs: 0, hits: 0, strays: 0, deviation: 0 },
  trace: [],
  hits: new Map(),
  lastTime: -Infinity,
});

/** The part of a performance worth saving. Whatever was sung in the current phrase is lost. */
export type SavedPerformance = Omit<Performance, 'trace' | 'hits' | 'lastTime'>;
export const savePerformance = ({ trace, hits, lastTime, ...saved }: Performance): SavedPerformance => saved;
export const restorePerformance = (saved: SavedPerformance): Performance => ({
  ...newPerformance(),
  ...saved,
  // JSON has no infinity and stores it as null
  poweredFrom: saved.poweredFrom ?? -Infinity,
});

export const isPowered = (performance: Performance, time: number) =>
  time >= performance.poweredFrom && time < performance.poweredFrom + POWER_MS;

export const wasHeard = ({ stats }: Performance) => stats.hits + stats.strays > HEARD_FRAMES;

export function usePower(performance: Performance, time: number) {
  if (performance.energy < 1) return;
  performance.energy = 0;
  performance.poweredFrom = time;
  performance.stats.powers++;
}

/** `from` is the song time to start at. */
export function createJudge(chart: Chart, from = 0) {
  const notes = chart.phrases.flatMap((phrase) => phrase.notes);
  const total = notes.reduce((sum, note) => sum + noteWeight(note), 0) || 1;
  const phrasePoints = (phrase: Phrase) => (BASE_POINTS * phraseWeight(phrase)) / total;
  /** Every note of the song, alone and without using the power. */
  const perfectScore =
    chart.phrases.map(phrasePoints).filter(Boolean).reduce((sum, points, i) => sum + points * multiplierOf(i + 1), 0) || 1;
  const goldenToFill =
    notes.filter((note) => note.kind === 'golden').reduce((sum, note) => sum + note.end - note.start, 0) * GOLDEN_SHARE_TO_FILL;
  const phraseFrom = (time: number) => {
    const index = chart.phrases.findIndex((phrase) => phrase.start >= time);
    return index < 0 ? chart.phrases.length : index;
  };
  let nextPhrase = phraseFrom(from);
  let judgedUntil = from;
  const jumped = (time: number) => time < judgedUntil - JUMP_BACK_MS || time > judgedUntil + JUMP_AHEAD_MS;

  /** The current note or, between notes, the next one. */
  const noteAt = (time: number) => {
    let low = 0;
    let high = notes.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (notes[middle].end > time) high = middle;
      else low = middle + 1;
    }
    return notes[low];
  };

  const phraseRatio = (performance: Performance, phraseNotes: Note[]) => {
    let sung = 0;
    let possible = 0;
    for (const note of phraseNotes) {
      const hit = (performance.hits.get(note) ?? []).reduce((sum, [from, to]) => sum + to - from, 0);
      sung += noteWeight(note) * Math.min(1, hit / (note.end - note.start) / FULL_NOTE);
      possible += noteWeight(note);
    }
    return possible ? sung / possible : null;
  };

  /** What a phrase is worth with what has been sung so far. It only grows as more notes are hit. */
  const award = (performance: Performance, phrase: Phrase, performances: Performance[]) => {
    const ratio = phraseRatio(performance, phrase.notes);
    if (ratio === null) return null;
    const leader = Math.max(...performances.map(({ score }) => score));
    const streak = ratio >= GOOD ? performance.streak + 1 : 0;
    const multiplier = multiplierOf(streak);
    const comeback = ratio >= GOOD && performance.score < leader * COMEBACK_GAP;
    const powered = phrase.end > performance.poweredFrom && phrase.start < performance.poweredFrom + POWER_MS;
    return {
      ratio,
      streak,
      multiplier,
      comeback,
      points: Math.round(phrasePoints(phrase) * ratio * multiplier * (comeback ? COMEBACK_BONUS : 1) * (powered ? POWER_BONUS : 1)),
    };
  };

  /** What was skipped is not judged, and what comes next starts clean. */
  const jumpTo = (performances: Performance[], time: number) => {
    nextPhrase = phraseFrom(time);
    for (const performance of performances) {
      performance.trace = [];
      performance.lastTime = -Infinity;
      performance.poweredFrom = -Infinity;
      for (const note of [...performance.hits.keys()]) if (note.end > time) performance.hits.delete(note);
    }
  };

  return {
    /** The note to sing at this time, as a MIDI number, or null when there is none or any pitch will do. */
    pitchAt(time: number) {
      const note = noteAt(time);
      const isSung = time >= note.start && time < note.end && (note.kind === 'normal' || note.kind === 'golden');
      return isSung ? note.pitch + MIDDLE_C : null;
    },

    /** Whether the song asks nobody to sing at this time, as in the intro. */
    isRest(time: number) {
      const note = noteAt(time - REST_MARGIN_MS);
      return note.start > time + REST_MARGIN_MS || note.end <= time - REST_MARGIN_MS;
    },

    /** Takes a MIDI note, or null when there is no voice. */
    hear(performance: Performance, time: number, midi: number | null) {
      const elapsed = Math.min(MAX_FRAME_MS, Math.max(0, time - performance.lastTime));
      performance.lastTime = time;
      if (midi === null) return;
      const note = noteAt(time);
      const pitch = nearestOctave(midi - MIDDLE_C, note.pitch);
      const inside = time >= note.start && time < note.end;
      const hit = inside && (note.kind === 'rap' || Math.abs(pitch - note.pitch) <= TOLERANCE);
      performance.trace = performance.trace.filter((point) => point.time > time - TRACE_MS);
      performance.trace.push({ time, pitch, hit });
      const { stats } = performance;
      if (!hit) {
        if (inside) stats.strays++;
        return;
      }
      stats.hits++;
      stats.deviation += note.kind === 'rap' ? 0 : Math.abs(pitch - note.pitch);

      const from = Math.max(note.start, time - elapsed);
      const segments = performance.hits.get(note) ?? [];
      const last = segments[segments.length - 1];
      if (note.kind === 'golden') {
        const covered = time - Math.max(from, last ? last[1] : from);
        stats.goldenMs += covered;
        performance.energy = Math.min(1, performance.energy + covered / goldenToFill);
      }
      if (last && from <= last[1] + 1) last[1] = Math.max(last[1], time);
      else segments.push([from, time]);
      performance.hits.set(note, segments);
    },

    /** Called every frame. Judges the phrases that have ended and returns true if there were any. */
    judge(performances: Performance[], time: number) {
      if (jumped(time)) jumpTo(performances, time);
      judgedUntil = time;

      let judged = false;
      while (nextPhrase < chart.phrases.length && chart.phrases[nextPhrase].end + PHRASE_GRACE_MS < time) {
        const phrase = chart.phrases[nextPhrase++];
        const awards = performances.map((performance) => award(performance, phrase, performances));
        performances.forEach((performance, i) => {
          const awarded = awards[i];
          if (!awarded) return;
          const { ratio, streak, multiplier, comeback, points } = awarded;
          performance.rating = ratio >= PERFECT ? 'perfect' : ratio >= GOOD ? 'good' : 'miss';
          Object.assign(performance, { streak, multiplier, comeback });
          performance.score += points;
          performance.stats.bestStreak = Math.max(performance.stats.bestStreak, performance.streak);
          if (performance.comeback) performance.stats.comebacks++;
          if (ratio >= PERFECT) performance.energy = Math.min(1, performance.energy + PERFECT_ENERGY);
          judged = true;
        });
      }
      return judged;
    },

    /** The score counting the phrase being sung, which is the one it will have when that phrase ends. */
    liveScore(performance: Performance, performances: Performance[]) {
      const phrase = chart.phrases[nextPhrase];
      return performance.score + ((phrase && award(performance, phrase, performances)?.points) ?? 0);
    },

    /** From 0 to 100, or null when the voice hardly arrived. It comes from the score, so whoever wins never has a lower grade. */
    grade: (performance: Performance) =>
      wasHeard(performance) ? Math.round(100 * Math.min(1, performance.score / perfectScore) ** GRADE_CURVE) : null,

    /** Where to resume so the current phrase can be sung whole, without repeating phrases already judged. */
    resumeAt(time: number) {
      const next = chart.phrases[nextPhrase];
      if (!next || jumped(time)) return time;
      const afterPrevious = nextPhrase ? chart.phrases[nextPhrase - 1].start + 1 : 0;
      return Math.min(time, Math.max(next.start - RESUME_LEAD_MS, afterPrevious));
    },
  };
}
export type Judge = ReturnType<typeof createJudge>;
