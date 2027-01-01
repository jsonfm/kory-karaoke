import { expect, test } from 'vitest';
import { en } from '../shared/texts/en';
import { setLanguage } from '../shared/language';
import { giveAwards } from './awards';
import { parseChart, type Chart, type Note } from './chart';
import { withPitchHints } from './pitchHints';
import { lrcToUltraStar } from './lrc';
import {
  PHRASE_GRACE_MS, POWER_MS, createJudge, newPerformance, restorePerformance, savePerformance, usePower,
  type Judge, type Performance,
} from './scoring';

const note = (start: number, extra: Partial<Note> = {}): Note => ({
  start, end: start + 1000, pitch: 4, text: 'la', kind: 'normal', ...extra,
});
const chartOf = (notes: Note[]): Chart => ({
  title: '', artist: '', video: null,
  phrases: notes.map((single) => ({ start: single.start, end: single.end, notes: [single] })),
});
const steady = chartOf(Array.from({ length: 10 }, (_, i) => note(i * 2000)));

/** Advances like the app: every frame is heard and judged. */
function run(judge: Judge, singers: Performance[], from: number, to: number, pitches: (number | null)[]) {
  for (let time = from; time < to; time += 25) {
    singers.forEach((singer, i) => judge.hear(singer, time, pitches[i]));
    judge.judge(singers, time);
  }
}

test('singing well raises the combo up to x4 and missing resets it', () => {
  const judge = createJudge(steady);
  const singer = newPerformance();
  const multipliers = steady.phrases.map((phrase, i) => {
    run(judge, [singer], phrase.start, phrase.start + 2000, [i === 8 ? null : 64]);
    return singer.multiplier;
  });
  expect(multipliers).toEqual([1, 2, 2, 3, 3, 4, 4, 4, 1, 1]);
});

test.each([[64, 'perfect'], [52, 'perfect'], [76, 'perfect'], [67, 'miss']])(
  'singing %i over an E (64) is a %s: the octave does not matter, the semitone does',
  (pitch, rating) => {
    const singer = newPerformance();
    run(createJudge(steady), [singer], 0, 1000 + PHRASE_GRACE_MS + 50, [pitch]);
    expect(singer.rating).toBe(rating);
  },
);

test('whoever is behind gets the comeback bonus', () => {
  const judge = createJudge(steady);
  const [leader, chaser] = [newPerformance(), newPerformance()];
  run(judge, [leader, chaser], 0, 2000, [64, null]);
  run(judge, [leader, chaser], 2000, 4000, [null, 64]);
  expect([leader.score, chaser.score]).toEqual([1000, 1250]);
  expect([leader.comeback, chaser.comeback]).toEqual([false, true]);
});

test('the live score never goes down and is the one the phrase ends with', () => {
  const judge = createJudge(steady);
  const [leader, chaser] = [newPerformance(), newPerformance()];
  const singers = [leader, chaser];
  let before = [0, 0];
  for (let time = 0; time < 12000; time += 25) {
    // The chaser misses half of each note
    const live = singers.map((singer) => judge.liveScore(singer, singers));
    if (judge.judge(singers, time)) expect(singers.map((singer) => singer.score)).toEqual(live);
    live.forEach((score, i) => expect(score).toBeGreaterThanOrEqual(before[i]));
    before = live;
    judge.hear(leader, time, 64);
    judge.hear(chaser, time, time % 1000 < 500 ? 64 : null);
  }
  expect(before[1]).toBeGreaterThan(0);
});

test('a golden note is worth double and freestyle notes do not score', () => {
  const judge = createJudge(chartOf([note(0, { kind: 'golden' }), note(2000), note(4000, { kind: 'freestyle' })]));
  const singer = newPerformance();
  run(judge, [singer], 0, 2000, [64]);
  expect(singer.score).toBe(6667);
  run(judge, [singer], 2000, 6000, [null]);
  expect(singer.score).toBe(6667);
});

test('seeking does not judge the skipped phrases', () => {
  const judge = createJudge(steady);
  const singer = newPerformance();
  run(judge, [singer], 0, 500, [null]);
  run(judge, [singer], 9500, 10000, [null]);
  run(judge, [singer], 3500, 4500, [null]);
  expect(singer.rating).toBeNull();
});

test('golden notes fill the power, and the power doubles points for 10 seconds', () => {
  const song = chartOf(Array.from({ length: 20 }, (_, i) => note(i * 2000, { kind: i < 4 ? 'golden' : 'normal' })));
  const singAlone = (withPower: boolean) => {
    const judge = createJudge(song);
    const singer = newPerformance();
    usePower(singer, 0);
    expect(singer.stats.powers).toBe(0);
    run(judge, [singer], 0, 6000, [64]);
    expect(singer.energy).toBe(1);
    const scores = [singer.score];
    if (withPower) usePower(singer, 6000);
    for (const [from, to] of [[6000, 6000 + POWER_MS], [6000 + POWER_MS, 24000]]) {
      run(judge, [singer], from, to, [64]);
      scores.push(singer.score);
    }
    return [scores[1] - scores[0], scores[2] - scores[1]];
  };
  const [plain, powered] = [singAlone(false), singAlone(true)];
  expect(powered[0] / plain[0]).toBeCloseTo(2, 2);
  expect(powered[1]).toBe(plain[1]);
});

test('each person gets a different award they truly earned', () => {
  setLanguage('en');
  const judge = createJudge(steady);
  const [tuned, wild, plain, silent] = [newPerformance(), newPerformance(), newPerformance(), newPerformance()];
  run(judge, [tuned, wild, plain, silent], 0, 20000, [64, 67, 64, null]);
  const titles = giveAwards([tuned, wild, plain, silent]).map((award) => award.title);
  expect(titles[1]).toBe(en.awards.freestyle.title);
  expect(titles[2]).toBe(en.awards.consolation.title);
  expect(titles[3]).toBe(en.awards.unheard.title);
  expect(new Set(titles).size).toBe(4);
});

test('the grade goes from 0 to 100, and there is none when the voice did not arrive', () => {
  const judge = createJudge(steady);
  const [perfect, wild, silent] = [newPerformance(), newPerformance(), newPerformance()];
  run(judge, [perfect, wild, silent], 0, 20000, [64, 67, null]);
  expect([perfect, wild, silent].map(judge.grade)).toEqual([100, 0, null]);
});

test('singing half of the song in tune is a grade worth celebrating', () => {
  const judge = createJudge(steady);
  const singer = newPerformance();
  run(judge, [singer], 0, 10000, [64]);
  run(judge, [singer], 10000, 20000, [67]);
  expect(judge.grade(singer)).toBeGreaterThan(50);
  expect(judge.grade(singer)).toBeLessThan(90);
});

test('resuming after a reload keeps the points and never judges a phrase twice', () => {
  const sing = (reloadAt: number | null) => {
    let judge = createJudge(steady);
    let singer = newPerformance();
    run(judge, [singer], 0, reloadAt ?? 20000, [64]);
    if (reloadAt === null) return singer.score;
    const resumeAt = judge.resumeAt(reloadAt - 25);
    expect(resumeAt).toBeLessThan(reloadAt);
    singer = restorePerformance(JSON.parse(JSON.stringify(savePerformance(singer))));
    judge = createJudge(steady, resumeAt);
    run(judge, [singer], resumeAt, 20000, [64]);
    return singer.score;
  };
  const complete = sing(null);
  for (const reloadAt of [4500, 5200, 5600, 6100]) expect(sing(reloadAt)).toBe(complete);
});

test('resuming after seeking respects the new position', () => {
  const judge = createJudge(steady);
  run(judge, [newPerformance()], 0, 500, [null]);
  expect(judge.resumeAt(9500)).toBe(9500);
});

test('the song rests only away from its notes', () => {
  const judge = createJudge(chartOf([note(5000), note(6400), note(12000)]));
  expect([0, 4700, 5500, 6200, 7600, 9000, 11700, 14000].map(judge.isRest)).toEqual([true, false, false, false, false, true, false, true]);
});

/** Two verses and the same chorus twice, with four seconds for each line. */
const lyrics = () =>
  parseChart(lrcToUltraStar(['una cosa', 'el coro va', 'otra cosa', 'el coro va'].map((text, i) => `[00:${String(i * 4 + 4).padStart(2, '0')}.00]${text}`).join('\n')));

/** Sings each line for three seconds from `late` ms after its start. `melody` gives the pitch for the line and the milliseconds sung. */
function singLines(melody: (line: number, at: number) => number | null, late = 0, hints?: [masks: string, levels: string]) {
  const judge = createJudge(hints ? withPitchHints(lyrics(), ...hints) : lyrics());
  const singer = newPerformance();
  const ratings: Performance['rating'][] = [];
  for (let time = 0; time < 24000; time += 40) {
    const line = Math.floor((time - 4000 - late) / 4000);
    const at = time - 4000 - late - line * 4000;
    judge.hear(singer, time, line >= 0 && line < 4 && at < 3000 ? melody(line, at) : null);
    if (judge.judge([singer], time)) ratings.push(singer.rating);
  }
  return { singer, ratings };
}
const tune = (line: number, at: number) => 60 + line % 2 * 2 + [0, 4, 7, 2][Math.floor(at / 750)];

test('without notes, a line is perfect only when it starts on time', () => {
  expect(singLines(tune)).toMatchObject({ ratings: ['perfect', 'perfect', 'perfect', 'perfect'], singer: { stats: { entries: 4 } } });
  expect(singLines(tune, 800)).toMatchObject({ ratings: ['good', 'good', 'good', 'good'], singer: { stats: { entries: 0 } } });
});

test('without notes, humming the same note all the time stops scoring', () => {
  expect(singLines(() => 60).ratings.slice(2)).toEqual(['miss', 'miss']);
});

// C, E and G all the time, with every line around F sharp
const HINTS: [string, string] = ['091091', '6'.repeat(15)];

test('without notes, only the ones that the song uses score, at about the height of the line and in any octave', () => {
  const alternating = (low: number, high: number) => (_: number, at: number) => (at % 800 < 400 ? low : high);
  expect(singLines(alternating(64, 67), 0, HINTS).ratings[0]).toBe('perfect');
  expect(singLines(alternating(52, 55), 0, HINTS).ratings[0]).toBe('perfect');
  expect(singLines(alternating(65, 69), 0, HINTS).ratings).toEqual(['miss', 'miss', 'miss', 'miss']);
  // A level lower, the lines are around C, and G is too far
  expect(singLines(alternating(67, 55), 0, [HINTS[0], '5'.repeat(15)]).ratings[0]).toBe('miss');
});

test('without notes, a right voice rides the bar of its word and a wrong one stays off it', () => {
  const chart = withPitchHints(lyrics(), ...HINTS);
  const judge = createJudge(chart);
  const singer = newPerformance();
  judge.hear(singer, 4100, 64);
  judge.hear(singer, 4140, 66);
  const [right, wrong] = singer.trace.map(({ pitch }) => Math.abs(pitch - chart.phrases[0].notes[0].pitch));
  expect(right).toBe(0);
  expect(wrong).toBeGreaterThanOrEqual(2.5);
});
