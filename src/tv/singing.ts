import { measureDelay, playBeeps, type VoiceFrame } from './calibration';
import type { Chart } from '../game/chart';
import { giveAwards, type Award } from '../game/awards';
import {
  createJudge, isPowered, newPerformance, restorePerformance, savePerformance, usePower,
  type Judge, type Performance, type SavedPerformance,
} from '../game/scoring';
import { BAND } from '../shared/band/characters';
import { MAX_SINGERS, type MicrophoneProblem, type MicrophoneStatus, type Singer } from '../shared/protocol';
import { createDelays } from './delays';
import { createOwnVoice } from './ownVoice';
import { createSongClock } from './songClock';

/** One per person, in order of arrival. */
export const COLORS = BAND.map(({ color }) => color);

/** Voices arrive late, by the microphone's delay plus the network. */
const HEARD_MS = 450;
/** A working microphone always picks up some noise. Longer than the usual pauses of a home network. */
const SILENT_MS = 3000;

/** In steps, so the screens are not updated for changes nobody would notice. */
const energyStep = ({ energy }: Performance) => Math.floor(energy * 20) / 20;

/** What changes on every frame, unlike `Singer`. */
export type LiveSinger = { score: number; energy: number; heard: boolean; hit: boolean };

type SingerView = Omit<Singer, 'name'> & { phoneId: string };
export type SavedSinger = { phoneId: string; color: string; performance: SavedPerformance };
export type VideoTime = { time: number; advancing: boolean };

/** Everything the TV knows about the singers: their voices, delays and scores. */
export function createSinging(videoTime: () => VideoTime | undefined, colorOf: (phoneId: string) => string) {
  const clock = createSongClock();
  const delays = createDelays();
  const ownVoice = createOwnVoice();
  /** The open ones, with the last frame that had any sound. */
  const microphones = new Map<string, { at: number; volume: number; pitch: number | null }>();
  const problems = new Map<string, MicrophoneProblem>();
  const colors = new Map<string, string>();
  const performances = new Map<string, Performance>();
  let invited: string[] = [];
  let judge: Judge | null = null;
  let judged = 0;
  let shift = 0;
  let advancing = false;
  let recording: Map<string, VoiceFrame[]> | null = null;
  /** Once the song ends, the list stays fixed even if someone closes their microphone. */
  let final: ReturnType<typeof everyone> | null = null;

  const performanceOf = (phoneId: string) => {
    const performance = performances.get(phoneId) ?? newPerformance();
    performances.set(phoneId, performance);
    return performance;
  };
  /** Everyone who has sung this song, even if their phone is gone. */
  const everyone = () => [...colors].map(([phoneId, color]) => ({ phoneId, color, performance: performanceOf(phoneId) }));
  /** Who is singing now: microphone open, invited to this turn and among the first MAX_SINGERS. */
  const active = () => {
    if (final) return final;
    const singers = [];
    for (const phoneId of microphones.keys()) {
      if (invited.length && !invited.includes(phoneId)) continue;
      if (!colors.has(phoneId) && colors.size >= MAX_SINGERS) continue;
      // Colors repeat in a big room, but never within a song
      const taken = [...colors.values()];
      const color = colors.get(phoneId) ?? [colorOf(phoneId), ...COLORS].find((candidate) => !taken.includes(candidate))!;
      colors.set(phoneId, color);
      singers.push({ phoneId, color, performance: performanceOf(phoneId) });
    }
    return singers;
  };

  const microphoneOf = (phoneId: string): MicrophoneStatus => {
    const last = microphones.get(phoneId);
    if (!last) return problems.get(phoneId) ?? 'closed';
    return performance.now() - last.at > SILENT_MS ? 'silent' : 'open';
  };

  return {
    active,
    microphoneOf,

    /** With nobody invited, anyone who opens their microphone sings. `resumed` continues a song from second `time`. */
    start(chart: Chart | null, singers: string[] = [], resumed: { time: number; singers: SavedSinger[] } = { time: 0, singers: [] }) {
      judge = chart && createJudge(chart, resumed.time * 1000 - shift);
      invited = singers;
      judged = 0;
      final = null;
      ownVoice.forget();
      delays.restart();
      performances.clear();
      colors.clear();
      for (const { phoneId, color, performance } of resumed.singers) {
        colors.set(phoneId, color);
        performances.set(phoneId, restorePerformance(performance));
      }
    },
    finish() {
      final = everyone();
    },

    saved: (): SavedSinger[] =>
      (final ?? everyone()).map(({ performance, ...singer }) => ({ ...singer, performance: savePerformance(performance) })),
    /** Best second of the video to resume from when it is now at `seconds`. */
    resumeAt: (seconds: number) =>
      judge ? Math.max(0, judge.resumeAt(seconds * 1000 - shift) + shift) / 1000 : seconds,

    /** Milliseconds the lyrics lag behind the video. */
    setShift(ms: number) {
      shift = ms;
      delays.restart();
    },

    /** The TV plays the music louder or quieter from now on. */
    musicChanged: () => ownVoice.forget(),

    openMicrophone(phoneId: string) {
      problems.delete(phoneId);
      microphones.set(phoneId, { at: performance.now(), volume: 0, pitch: null });
    },
    closeMicrophone(phoneId: string, problem: MicrophoneProblem | null = null) {
      microphones.delete(phoneId);
      if (problem) problems.set(phoneId, problem);
      else problems.delete(phoneId);
      // Anyone who never scored frees their place and stays out of the results
      if (!performances.get(phoneId)?.score) colors.delete(phoneId);
    },

    usePower(phoneId: string) {
      const singer = active().find((other) => other.phoneId === phoneId);
      if (singer && advancing) usePower(singer.performance, clock.at(performance.now()) - shift);
    },

    /** What a phone hears right now, also between songs, or null. */
    voiceOf(phoneId: string) {
      const last = microphones.get(phoneId);
      return last && performance.now() - last.at < HEARD_MS ? last : null;
    },

    hear(phoneId: string, frame: VoiceFrame) {
      if (frame.volume > 0 && microphones.has(phoneId)) microphones.set(phoneId, { at: performance.now(), volume: frame.volume, pitch: frame.pitch });
      if (recording) return void recording.set(phoneId, [...(recording.get(phoneId) ?? []), frame]);
      if (!judge || !advancing || !active().some((singer) => singer.phoneId === phoneId)) return;
      const { pitchAt, isRest, isLineStart } = judge;
      const singer = performanceOf(phoneId);
      const songTime = (time: number) => clock.at(time) - shift;
      delays.hear(phoneId, frame, (time) => pitchAt(songTime(time)));
      const time = frame.time - delays.of(phoneId);
      const sungAt = songTime(time);
      judge.hear(singer, sungAt, ownVoice.hear(phoneId, { ...frame, time }, isRest(sungAt)));
      if (singer.voiceSince === sungAt) {
        delays.hearStart(phoneId, frame.time, (time) => isLineStart(songTime(time)));
      }
    },

    /** Called every frame. Returns the lyrics time and whether a phrase was judged. */
    tick(now: number) {
      const video = videoTime();
      if (video) {
        advancing = video.advancing;
        clock.update(now, video.time * 1000, advancing);
      }
      const time = clock.at(now) - shift;
      const scored = Boolean(advancing && judge?.judge(active().map(({ performance }) => performance), time));
      if (scored) judged++;
      return { time, scored };
    },

    views(): SingerView[] {
      const time = clock.at(performance.now()) - shift;
      const singers = active();
      const performances = singers.map(({ performance }) => performance);
      return singers.map(({ phoneId, color, performance: singer }) => ({
        phoneId,
        color,
        // The phones show the same score as the TV, but the results only count judged phrases
        score: judge && !final ? judge.liveScore(singer, performances) : singer.score,
        grade: judge?.grade(singer) ?? null,
        multiplier: singer.multiplier,
        rating: singer.rating,
        comeback: singer.comeback,
        energy: energyStep(singer),
        powered: isPowered(singer, time),
        silent: microphoneOf(phoneId) === 'silent',
        judged,
      }));
    },

    /** In the same order as `views`. */
    live(time: number): LiveSinger[] {
      const performances = active().map(({ performance }) => performance);
      return performances.map((singer) => {
        const last = singer.trace[singer.trace.length - 1];
        const heard = last !== undefined && time - last.time < HEARD_MS;
        return {
          score: judge!.liveScore(singer, performances),
          energy: energyStep(singer),
          heard,
          hit: heard && last.hit,
        };
      });
    },

    /** In the same order as `views`. */
    awards: (): Award[] => giveAwards(active().map((singer) => singer.performance)),

    /** Measures every open microphone. Returns each phone's delay, or null if it did not hear the beeps. */
    async calibrate(): Promise<Map<string, number | null>> {
      const heard = (recording = new Map());
      const { starts, done } = playBeeps();
      await done;
      recording = null;
      const results = new Map([...microphones.keys()].map((phoneId) => [phoneId, measureDelay(starts, heard.get(phoneId) ?? [])]));
      for (const [phoneId, delay] of results) if (delay !== null) delays.set(phoneId, delay);
      return results;
    },
  };
}
export type Singing = ReturnType<typeof createSinging>;
