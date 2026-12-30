import { createSignal } from 'solid-js';
import { STORAGE_KEYS } from '../shared/storageKeys';

export type MotionLevel = 'high' | 'medium' | 'low';
export type MotionChoice = 'auto' | MotionLevel;

const WINDOW_MS = 1000;
const SLOW_WINDOWS = 2;
/** Longer than this is a hidden page, not a slow phone. */
const PAUSE_MS = 500;
/** Average time between frames that a level cannot keep up with. Battery savers cap phones at 33 ms, which medium accepts. */
const TOO_SLOW_MS = { high: 22, medium: 40, low: Infinity };
const LOWER: Record<MotionLevel, MotionLevel> = { high: 'medium', medium: 'low', low: 'low' };

/** Returns a function to call on every frame. It lowers the level when the phone is slow for a while, not for one hiccup. */
export function createPacer(level: () => MotionLevel, setLevel: (level: MotionLevel) => void) {
  let last = -Infinity;
  let elapsed = 0;
  let frames = 0;
  let slowWindows = 0;
  return (now: number) => {
    const interval = now - last;
    last = now;
    if (interval > PAUSE_MS) return;
    elapsed += interval;
    frames++;
    if (elapsed < WINDOW_MS) return;
    slowWindows = elapsed / frames > TOO_SLOW_MS[level()] ? slowWindows + 1 : 0;
    elapsed = frames = 0;
    if (slowWindows < SLOW_WINDOWS) return;
    slowWindows = 0;
    setLevel(LOWER[level()]);
  };
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const [choice, setChoice] = createSignal((localStorage.getItem(STORAGE_KEYS.motion) ?? 'auto') as MotionChoice);
const [measured, setMeasured] = createSignal<MotionLevel>(reducedMotion ? 'low' : 'high');

export const motionChoice = choice;
export const chooseMotion = (next: MotionChoice) => {
  localStorage.setItem(STORAGE_KEYS.motion, next);
  setChoice(next);
};
/** How much this phone animates. */
export const motion = () => {
  const chosen = choice();
  return chosen === 'auto' ? measured() : chosen;
};
export const measureFrame = createPacer(motion, setMeasured);
