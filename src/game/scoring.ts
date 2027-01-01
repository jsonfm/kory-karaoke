import { isOnlyLyrics, type Chart, type Note, type NoteKind, type Phrase } from './chart';
import { fitsSong } from './pitchMasks';

export type Rating = 'perfect' | 'good' | 'miss';
/** Song milliseconds and semitones from middle C, like the notes. */
export type VoicePoint = { time: number; pitch: number; hit: boolean };

const BASE_POINTS = 10000;
const WEIGHT: Record<NoteKind, number> = { normal: 1, golden: 2, rap: 0.5, chorus: 1, freestyle: 0 };
const TOLERANCE = 1.2;
const MIDDLE_C = 60;
/** Nobody fills a note end to end: this share already counts as complete. */
const FULL_NOTE = 0.8;
// Songs without notes: only the start of each line is real, and the times of its words are a guess
/** How much of a line is worth starting it on time. The rest is singing it. */
const ENTRY_SHARE = 0.3;
const ENTRY_MS = 300;
/** To learn a microphone's delay: nobody starts a line exactly on time, and neither do the published lyrics. */
const LINE_START_MS = 100;
/** A shorter silence is a consonant. */
const BREATH_MS = 120;
/** Share of a line that already counts as complete: it lasts until the next one, and nobody sings that long. */
const FULL_LINE = 0.55;
/** The same when the right notes are known, because nobody hits all of them. */
const FULL_LINE_IN_TUNE = 0.42;
/** The same note for longer than this is humming, not singing. */
const HELD_MS = 6000;
const HELD_SEMITONES = 1;
/** Nobody repeats a chorus exactly the same. */
const CHORUS_TOLERANCE = 1.5;
const CHORUS_SLACK_MS = 160;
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

/** The melody that a singer gave to the words of this phrase the first time they sang them. */
export const chorusMelody = (performance: Performance, phrase: Phrase) =>
  phrase.echoes?.map((earlier) => performance.melodies.get(earlier)).find(Boolean) ?? [];

const isGolden = ({ kind }: Note) => kind === 'golden' || kind === 'chorus';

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
    /** Lines started on time, in songs without notes. */
    entries: number;
    hits: number;
    strays: number;
    /** Total semitones off target across all hits. */
    deviation: number;
  };
  trace: VoicePoint[];
  /** Stretches of each note that were hit. */
  hits: Map<Note, [number, number][]>;
  /** Lines started on time. */
  entries: Set<Phrase>;
  /** The right notes sung in each line, to compare it when its words come back. `at` counts from the start of the line. */
  melodies: Map<Phrase, { at: number; pitch: number }[]>;
  lastTime: number;
  lastVoice: number;
  /** When the voice last came back from a silence. */
  voiceSince: number;
  /** The note the voice has not left, and for how long it has sounded. */
  held: { pitch: number; ms: number } | null;
};

export const newPerformance = (): Performance => ({
  score: 0,
  streak: 0,
  multiplier: 1,
  rating: null,
  comeback: false,
  energy: 0,
  poweredFrom: -Infinity,
  stats: { bestStreak: 0, comebacks: 0, powers: 0, goldenMs: 0, entries: 0, hits: 0, strays: 0, deviation: 0 },
  trace: [],
  hits: new Map(),
  entries: new Set(),
  melodies: new Map(),
  lastTime: -Infinity,
  lastVoice: -Infinity,
  voiceSince: -Infinity,
  held: null,
});

/** The part of a performance worth saving. Whatever was sung in the current phrase is lost. */
export type SavedPerformance = Omit<Performance, 'trace' | 'hits' | 'entries' | 'melodies' | 'lastTime' | 'lastVoice' | 'voiceSince' | 'held'>;
export const savePerformance = ({ trace, hits, entries, melodies, lastTime, lastVoice, voiceSince, held, ...saved }: Performance): SavedPerformance => saved;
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
  const onlyLyrics = isOnlyLyrics(chart.phrases);
  const total = notes.reduce((sum, note) => sum + noteWeight(note), 0) || 1;
  const phrasePoints = (phrase: Phrase) => (BASE_POINTS * phraseWeight(phrase)) / total;
  /** Every note of the song, alone and without using the power. */
  const perfectScore =
    chart.phrases.map(phrasePoints).filter(Boolean).reduce((sum, points, i) => sum + points * multiplierOf(i + 1), 0) || 1;
  const fullLine = chart.pitchBlocks?.length ? FULL_LINE_IN_TUNE : FULL_LINE;
  const goldenToFill =
    notes.filter(isGolden).reduce((sum, note) => sum + note.end - note.start, 0) * GOLDEN_SHARE_TO_FILL * (onlyLyrics ? fullLine : 1);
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

  const lineRatio = (performance: Performance, phrase: Phrase) => {
    const sung = phrase.notes
      .flatMap((note) => performance.hits.get(note) ?? [])
      .reduce((sum, [from, to]) => sum + to - from, 0);
    const filled = Math.min(1, sung / (phrase.end - phrase.start) / fullLine);
    return filled * (1 - ENTRY_SHARE) + (performance.entries.has(phrase) ? ENTRY_SHARE : 0);
  };

  const matchesChorus = (performance: Performance, phrase: Phrase, at: number, pitch: number) => {
    const near = chorusMelody(performance, phrase).filter((point) => Math.abs(point.at - at) <= CHORUS_SLACK_MS);
    return !near.length || near.some((point) => Math.abs(nearestOctave(pitch, point.pitch) - point.pitch) <= CHORUS_TOLERANCE);
  };

  /** The voice came back from a silence. Near the start of a line, that is starting it on time. */
  const hearEntry = (performance: Performance, time: number) => {
    const phrase = chart.phrases.find(({ start }) => Math.abs(time - start) <= ENTRY_MS);
    if (!phrase || performance.entries.has(phrase)) return;
    performance.entries.add(phrase);
    performance.stats.entries++;
  };

  /** Whether a voice at this time sings its line, when there are no notes to tell. */
  const singsLine = (performance: Performance, time: number, pitch: number, elapsed: number) => {
    const { held } = performance;
    const isHeld = held !== null && Math.abs(nearestOctave(pitch, held.pitch) - held.pitch) <= HELD_SEMITONES;
    performance.held = isHeld ? { ...held, ms: held.ms + elapsed } : { pitch, ms: 0 };
    const phrase = chart.phrases.find(({ start, end }) => time >= start && time < end);
    if (!phrase) return false;
    if (!fitsSong(chart.pitchBlocks ?? [], time, pitch)) return false;
    const at = time - phrase.start;
    const matches = matchesChorus(performance, phrase, at, pitch);
    performance.melodies.set(phrase, [...(performance.melodies.get(phrase) ?? []), { at, pitch }]);
    return matches && performance.held.ms < HELD_MS;
  };

  const phraseRatio = (performance: Performance, phrase: Phrase) => {
    if (onlyLyrics) return lineRatio(performance, phrase);
    let sung = 0;
    let possible = 0;
    for (const note of phrase.notes) {
      const hit = (performance.hits.get(note) ?? []).reduce((sum, [from, to]) => sum + to - from, 0);
      sung += noteWeight(note) * Math.min(1, hit / (note.end - note.start) / FULL_NOTE);
      possible += noteWeight(note);
    }
    return possible ? sung / possible : null;
  };

  /** What a phrase is worth with what has been sung so far. It only grows as more notes are hit. */
  const award = (performance: Performance, phrase: Phrase, performances: Performance[]) => {
    const ratio = phraseRatio(performance, phrase);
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
      performance.lastVoice = -Infinity;
      performance.held = null;
      for (const phrase of chart.phrases.filter(({ end }) => end > time)) {
        performance.entries.delete(phrase);
        performance.melodies.delete(phrase);
      }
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
      if (time - performance.lastVoice > BREATH_MS) {
        performance.voiceSince = time;
        if (onlyLyrics) hearEntry(performance, time);
      }
      performance.lastVoice = time;
      const right = onlyLyrics
        ? singsLine(performance, time, midi - MIDDLE_C, elapsed)
        : note.kind === 'rap' || Math.abs(pitch - note.pitch) <= TOLERANCE;
      const hit = inside && right;
      performance.trace = performance.trace.filter((point) => point.time > time - TRACE_MS);
      performance.trace.push({ time, pitch, hit });
      const { stats } = performance;
      if (!hit) {
        if (inside) stats.strays++;
        return;
      }
      stats.hits++;
      stats.deviation += onlyLyrics || note.kind === 'rap' ? 0 : Math.abs(pitch - note.pitch);

      const from = Math.max(note.start, time - elapsed);
      const segments = performance.hits.get(note) ?? [];
      const last = segments[segments.length - 1];
      if (isGolden(note)) {
        const covered = time - Math.max(from, last ? last[1] : from);
        stats.goldenMs += covered;
        performance.energy = Math.min(1, performance.energy + covered / goldenToFill);
      }
      if (last && from <= last[1] + 1) last[1] = Math.max(last[1], time);
      else segments.push([from, time]);
      performance.hits.set(note, segments);
    },

    /** Whether a line starts close to this time. Always false in songs with notes. */
    isLineStart: (time: number) =>
      onlyLyrics && chart.phrases.some(({ start }) => Math.abs(time - start) <= LINE_START_MS),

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
