import type { Mood } from '../../game/verdict';
import type { Character } from './characters';

/** How a singer acts in the results. `nervous` waits for the grade. */
export type Pose = Mood | 'nervous';

/** What a singer is living right now. */
export type Moment = {
  /** From 0 to 1. */
  loud: number;
  singing: boolean;
  /** A note that has lasted for a while. */
  longNote: boolean;
  /** From -1, low for this voice, to 1, high. */
  reach: number;
  rating: 'perfect' | 'good' | 'miss' | null;
  powered: boolean;
  /** The power is full and waits for a tap. */
  ready: boolean;
  asleep: boolean;
  pose?: Pose;
  /** The gold that fills the head, from 0 to 1. */
  energy: number;
};
/** Waits for something to happen. */
export const CALM: Moment = { loud: 0, singing: false, longNote: false, reach: 0, rating: null, powered: false, ready: false, asleep: false, energy: 0 };

/** Elbow and hand of the left arm, then of the right one. */
type Arms = [number, number, number, number, number, number, number, number, number, number, number, number];
const ARMS = {
  up: [-0.98, 1.02, 0.2, -1.3, 1.46, 0.38, 1, 1.14, 0.2, 1.32, 1.6, 0.42],
  sky: [-0.86, 0.78, 0.2, -0.58, 0.86, 0.62, 1.02, 1.3, 0.15, 1.42, 1.86, 0.3],
  hip: [-0.98, 1, 0.1, -1.32, 1.42, 0.3, 1.04, 0.98, 0.05, 0.66, 0.72, 0.34],
  open: [-0.98, 0.98, 0.2, -1.44, 1.06, 0.42, 0.98, 0.98, 0.2, 1.44, 1.06, 0.42],
  high: [-0.98, 1.3, 0.15, -1.28, 1.92, 0.3, 0.98, 1.3, 0.15, 1.28, 1.92, 0.3],
  low: [-0.72, 0.86, 0.2, -0.98, 0.6, 0.42, 0.72, 0.86, 0.2, 0.98, 0.6, 0.42],
  tense: [-0.84, 0.84, 0.22, -0.5, 1.04, 0.66, 0.84, 0.84, 0.22, 0.5, 1.04, 0.66],
} satisfies Record<string, Arms>;

/** Everything that moves in a singer. Every value changes little by little, except the hop. */
export type Look = {
  lids: [number, number];
  gaze: [number, number];
  brows: [number, number];
  /** Positive brows look worried, and negative ones look fierce. */
  worry: number;
  /** Above 0 the closed eyes look asleep, and below it they smile. */
  closed: number;
  smile: number;
  open: number;
  /** Nod, turn and tilt of the head, in radians. */
  head: [number, number, number];
  lean: number;
  arms: Arms;
  hop: number;
  /** Above 1, taller and thinner. */
  stretch: number;
  glasses: number;
  dizzy: number;
};

const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const mixArms = (from: readonly number[], to: readonly number[], amount: number) => from.map((value, i) => mix(value, to[i], amount)) as Arms;
/** Moves both hands, the right one against the left one when `against` is -1. */
const wave = (arms: readonly number[], amount: number, against = 1) =>
  arms.map((value, i) => (i === 4 ? value + amount : i === 10 ? value + amount * against : i === 1 ? value + amount * 0.4 : i === 7 ? value + amount * 0.4 * against : value)) as Arms;
const SHUT: [number, number] = [-1.02, -1.02];
const SLEEPY = 0.27;
const SMILING = -0.6;

/** How a character looks at a moment. `time` is in seconds, and makes it sway. */
export function act({ face, pose: stance }: Character, moment: Moment, time: number): Look {
  const { loud, singing, reach, rating, powered, ready, pose } = moment;
  const beat = Math.sin(time * 5);
  const voice = singing ? 0.25 + loud * 0.75 : loud * 0.25;
  const look: Look = {
    lids: [...face.lids],
    gaze: [face.gaze[0] + 0.12 * Math.sin(time * 0.7), face.gaze[1] + 0.05 * Math.sin(time * 1.1)],
    brows: [face.brows[0] + 0.06 * voice, face.brows[1] + 0.06 * voice],
    worry: 0,
    closed: SLEEPY,
    smile: 0.45,
    open: voice,
    head: [-0.06 - 0.1 * voice - 0.12 * reach, 0.1 + 0.14 * Math.sin(time * 0.9), -0.05 + 0.05 * Math.sin(time * 1.7)],
    lean: singing ? 0.05 * Math.sin(time * 3.4) : 0,
    arms: wave(mixArms(ARMS[stance], ARMS.high, singing ? 0.25 + 0.5 * Math.max(0, reach) : 0), 0.05 * Math.sin(time * 1.7) + 0.16 * loud * Math.sin(time * 6.8), -1),
    hop: 0,
    stretch: 1 + 0.012 * Math.sin(time * 1.7) + 0.05 * reach,
    glasses: powered ? 1 : 0,
    dizzy: 0,
  };
  const jump = () => {
    look.hop = 0.34 * Math.abs(beat);
    look.stretch = 1.03 - 0.1 * (1 - Math.abs(beat)) ** 2;
  };

  if (moment.asleep || pose === 'asleep') {
    const breath = Math.sin(time * 1.6);
    return { ...look, lids: SHUT, smile: 0.2, open: 0.06 + 0.04 * breath, head: [0.16 + 0.03 * breath, 0.1, 0.16], arms: ARMS.low, lean: 0.03, stretch: 1 + 0.018 * breath };
  }
  if (pose === 'nervous') {
    return {
      ...look, lids: [0.9, 0.9], gaze: [0.35 * Math.sin(time * 3.5), 0], brows: [0.7, 0.72], worry: 0.3, smile: -0.25, open: 0.14 + 0.05 * Math.sin(time * 21),
      head: [0.04, 0.12 * Math.sin(time * 3.5), 0.02 * Math.sin(time * 38)], arms: wave(ARMS.tense, 0.03 * Math.sin(time * 34), -1), lean: 0.012 * Math.sin(time * 38),
    };
  }
  if (pose === 'dizzy') {
    const sway = Math.sin(time * 2.2);
    return { ...look, lids: [0.9, 0.9], dizzy: 0.01 + time * 0.5, brows: [0.7, 0.66], worry: 0.35, smile: -0.5, open: 0.2, head: [0.05, 0.2 * Math.cos(time * 2.2), 0.22 * sway], lean: 0.12 * sway, arms: wave(ARMS.open, 0.2 * sway, -1) };
  }
  if (pose === 'wink') {
    return { ...look, lids: [0.6, -1.02], closed: SMILING, gaze: [0.1, 0.05], brows: [0.72, 0.58], smile: 0.9, open: 0.35, head: [-0.05, 0.15, -0.14 + 0.03 * Math.sin(time * 2)], arms: wave(ARMS.sky, 0.06 * Math.sin(time * 4), -1), lean: -0.06 };
  }
  if (pose === 'star' || pose === 'happy') {
    if (pose === 'star') jump();
    return {
      ...look, lids: pose === 'happy' ? SHUT : [1, 1], closed: SMILING, glasses: pose === 'star' ? 1 : 0, brows: [0.74, 0.74], smile: 0.6, open: 0.8 + 0.2 * Math.sin(time * 9),
      head: [-0.16, 0.16 * beat, 0.1 * beat], lean: 0.09 * beat, arms: wave(ARMS.high, 0.16 * beat, pose === 'happy' ? -1 : 1),
    };
  }

  if (ready) jump();
  if (powered) {
    look.head[2] += 0.1 * Math.sin(time * 8);
    look.arms = wave(mixArms(ARMS[stance], ARMS.high, 0.7), 0.2 * Math.sin(time * 8), -1);
  }
  if (rating === 'miss') return { ...look, lids: [0.8, 0.3], gaze: [-0.3, -0.1], brows: [0.72, 0.6], worry: 0.35, smile: -0.6, head: [0.1, -0.1, -0.12], arms: ARMS.low, stretch: 0.94 };
  if (rating === 'perfect' || moment.longNote) return { ...look, lids: SHUT, closed: SMILING, brows: [0.74, 0.74], smile: 0.6, arms: mixArms(look.arms, ARMS.high, 0.7) };
  return look;
}

/** A random-looking blink, different for each singer. */
export const blinks = (time: number, seed: number) => (time + seed * 1.37) % 3.7 < 0.13;
