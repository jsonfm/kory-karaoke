import type { Award } from '../game/awards';
import type { Rating } from '../game/scoring';
import type { Song } from '../game/songs';
import type { AppLanguage } from './language';
import type { MotionChoice, MotionLevel } from './motion';

export type EffectsLevel = 'off' | 'medium' | 'high';
/** How much the voices stand out from the music on the TV. */
export type VoiceLevel = 'off' | 'normal' | 'high' | 'max';

export const MAX_SINGERS = 4;
/** A quieter sound is taken for the song playing on the TV, which would score by itself. The TV uses it until it learns how loud each phone hears the song. */
export const MIN_VOLUME = 0.012;

/** The drum roll before the grades. */
export const DRUM_ROLL_MS = 3500;

export const REACTIONS = [
  { emoji: '👏', name: 'applause' },
  { emoji: '❤️', name: 'heart' },
  { emoji: '🔥', name: 'fire' },
  { emoji: '😂', name: 'laugh' },
  { emoji: '🎉', name: 'party' },
] as const;

/** Why the video does not play: a code from YouTube, or a reason of ours. */
export type VideoError = number | 'blockedByIp' | 'needsPress' | 'cutByYouTube' | 'stalled' | 'noYouTube';

/** A song with its UltraStar text, from a file that someone imported. */
export type ImportedSong = { song: Song; text: string };

/** `chart` is the UltraStar text, or null when the TV already has it or there is none. `singers` holds Person ids, and empty means anyone can sing. */
export type NewTurn = { song: Song; chart: string | null; shift: number; singers: number[] };
export type Turn = { id: number; song: Song; singers: string[] };

/** The TV only obeys these when they come from the host. */
export type HostMessage =
  | ({ type: 'addTurn'; now: boolean } & NewTurn)
  | { type: 'moveTurn'; id: number; to: number }
  | { type: 'removeTurn'; id: number }
  | { type: 'next' }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'exit' }
  | { type: 'seek'; time: number }
  | { type: 'shift'; ms: number }
  | { type: 'effects'; level: EffectsLevel }
  | { type: 'light'; on: boolean }
  | { type: 'graphics'; choice: MotionChoice }
  | { type: 'voiceLevel'; level: VoiceLevel }
  | { type: 'language'; language: AppLanguage }
  | { type: 'calibrate' }
  | { type: 'handOver'; to: number }
  | { type: 'addSongs'; songs: ImportedSong[] }
  | { type: 'clearSongs' }
  | { type: 'end' };

/** Why a phone could not open its microphone. */
export type MicrophoneProblem = 'needsHttps' | 'notAllowed' | 'failed';
/** What the TV knows of a microphone. `silent` is open, but no sound arrives from it. */
export type MicrophoneStatus = 'closed' | 'open' | 'silent' | MicrophoneProblem;

export type PhoneMessage =
  | HostMessage
  /** `pin` is only needed the first time; after that `token` is what the TV gave back and proves who this phone is. `favorite` is the color of the singer they chose last, and only counts on arrival. */
  | { type: 'hello'; phoneId: string; name: string; language: AppLanguage; favorite?: string; pin?: string; token?: string }
  /** To be the singer of this color, if it is free. */
  | { type: 'character'; color: string }
  /** The TV only obeys it while the host is not connected. */
  | { type: 'takeControl' }
  | { type: 'power' }
  /** Index into REACTIONS, so nobody can put free text on the screen. */
  | { type: 'reaction'; index: number }
  | { type: 'microphone'; open: boolean; problem: MicrophoneProblem | null }
  /** `time` is already on the TV's clock. `pitch` is a MIDI note, maybe from the TV itself or from another singer. */
  | { type: 'voice'; time: number; pitch: number | null; volume: number }
  | { type: 'ping'; sentAt: number };

/** Measured by the TV, to know how many effects it can handle. */
export type Diagnostics = {
  browser: string;
  screen: string;
  gpu: string;
  fps: number;
  worstFrameMs: number;
  /** Resolution YouTube chose. */
  quality: string;
  /** Times the browser's player failed since the page opened. */
  videoFailures: number;
  /** Voices that reach the TV, and how many of them its browser lets sound. */
  voicesReceived: number;
  voicesPlaying: number;
  /** Of the loudest voice that arrives, in decibels, or null when none does or the browser does not say. */
  voicesDb: number | null;
};

export type Singer = {
  name: string;
  color: string;
  score: number;
  /** From 0 to 100, or null when the voice hardly arrived. */
  grade: number | null;
  multiplier: number;
  rating: Rating | null;
  comeback: boolean;
  /** From 0 to 1. */
  energy: number;
  powered: boolean;
  /** Their microphone is open, but no sound arrives from it. */
  silent: boolean;
  /** Phrases judged so far. Changes with every rating, even a repeated one. */
  judged: number;
};

export type TvState = {
  song: Song | null;
  playing: boolean;
  time: number;
  duration: number;
  /** Milliseconds the lyrics lag behind the video. */
  shift: number;
  effects: EffectsLevel;
  /** For slow TVs: a smaller video and no confetti. */
  light: boolean;
  /** How the TV draws the singers. `level` is the one in use, which `auto` changes by itself. */
  graphics: { choice: MotionChoice; level: MotionLevel };
  /** Unless it is off, the TV plays the voices of whoever is singing. */
  voiceLevel: VoiceLevel;
  error: VideoError | null;
  hasChart: boolean;
  singers: Singer[];
  /** Names of the people singing this song. Empty: anyone. */
  invited: string[];
  turns: Turn[];
  /** In the same order as `singers`, once the song ends. */
  awards: Award[];
  /** The song ended and the results are showing. */
  finished: boolean;
  /** The drum roll is over and the grades are out. */
  revealed: boolean;
  /** Notice while the delay is being measured, or its result. */
  calibration: string | null;
  diagnostics: Diagnostics;
};

export const initialTvState = (): TvState => ({
  song: null,
  playing: false,
  time: 0,
  duration: 0,
  shift: 0,
  effects: 'off',
  light: false,
  graphics: { choice: 'auto', level: 'high' },
  voiceLevel: 'off',
  error: null,
  hasChart: false,
  singers: [],
  invited: [],
  turns: [],
  awards: [],
  finished: false,
  revealed: false,
  calibration: null,
  diagnostics: { browser: '', screen: '', gpu: '', fps: 0, worstFrameMs: 0, quality: '', videoFailures: 0, voicesReceived: 0, voicesPlaying: 0, voicesDb: null },
});

/** `id` is a number for this session, not the phone's id: whoever knows that one can control the karaoke. */
export type Person = { id: number; name: string; color: string; isHost: boolean };

/** What one phone knows about the TV. `color`, `freeColors`, `me`, `award` and `canSing` are about that phone. */
export type PhoneView = {
  isHost: boolean;
  /** Of the whole room. */
  language: AppLanguage;
  people: Person[];
  color: string;
  /** Of the singers they can be, with their own. */
  freeColors: string[];
  me: Singer | null;
  award: Award | null;
  canSing: boolean;
  state: TvState;
};

/** What the queue and the settings need. The host's phone and the TV itself both provide it. */
export type HostControls = { tv: Pick<PhoneView, 'isHost' | 'state'>; send(message: HostMessage): void };

/** `origin` is the address the TV page was opened from. It tells a published TV from one in development, but the TV itself reports it, so it proves nothing. */
export type TvInfo = { name: string; origin: string };

export type TvMessage =
  | ({ type: 'state' } & PhoneView)
  | { type: 'pong'; sentAt: number; tvTime: number }
  /** The imported songs that the TV holds, without their text. Only for the host. */
  | { type: 'songs'; songs: Song[] }
  /** The answer to a phone that has not given the right PIN yet. */
  | { type: 'locked'; tv: TvInfo; wrongPin: boolean }
  /** The secret to send back on every later `hello`, so a leaked phone id alone cannot stand in for this phone. */
  | { type: 'paired'; token: string }
  | { type: 'ended' };
