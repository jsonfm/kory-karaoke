import { createSignal } from 'solid-js';
import { STORAGE_KEYS } from '../shared/storageKeys';

/** With `pictures`, the singers are not drawn in 3D. */
export type MotionLevel = 'high' | 'medium' | 'low' | 'pictures';
export type MotionChoice = 'auto' | MotionLevel;

const WINDOW_MS = 1000;
const SLOW_WINDOWS = 2;
/** Longer than this is a hidden page, not a slow device. */
const PAUSE_MS = 500;
/** Average time between frames that a level cannot keep up with. Battery savers cap phones at 33 ms, which medium accepts. */
const TOO_SLOW_MS = { high: 22, medium: 40, low: 110, pictures: Infinity };
const LOWER: Record<MotionLevel, MotionLevel> = { high: 'medium', medium: 'low', low: 'pictures', pictures: 'pictures' };
const HIGHER: Record<MotionLevel, MotionLevel> = { high: 'high', medium: 'high', low: 'medium', pictures: 'pictures' };
/** Only a device that draws every frame in time may try the next level. */
const SMOOTH_MS = 20;
const SMOOTH_WINDOWS = 15;

/** Returns a function to call on every frame. It lowers the level when the device is slow for a while, not for one hiccup. When it runs smoothly it tries a higher one, and waits twice as long after each attempt that fails. */
export function createPacer(level: () => MotionLevel, setLevel: (level: MotionLevel) => void) {
  let last = -Infinity;
  let elapsed = 0;
  let frames = 0;
  let slowWindows = 0;
  let smoothWindows = 0;
  let patience = SMOOTH_WINDOWS;
  return (now: number) => {
    const interval = now - last;
    last = now;
    if (interval > PAUSE_MS) return;
    elapsed += interval;
    frames++;
    if (elapsed < WINDOW_MS) return;
    const average = elapsed / frames;
    slowWindows = average > TOO_SLOW_MS[level()] ? slowWindows + 1 : 0;
    smoothWindows = average < SMOOTH_MS ? smoothWindows + 1 : 0;
    elapsed = frames = 0;
    if (slowWindows >= SLOW_WINDOWS) {
      slowWindows = 0;
      patience *= 2;
      setLevel(LOWER[level()]);
    } else if (smoothWindows >= patience) {
      smoothWindows = 0;
      setLevel(HIGHER[level()]);
    }
  };
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const [choice, setChoice] = createSignal((localStorage.getItem(STORAGE_KEYS.motion) ?? 'auto') as MotionChoice);
const [measured, setMeasured] = createSignal<MotionLevel>('high');

export const motionChoice = choice;
export const chooseMotion = (next: MotionChoice) => {
  localStorage.setItem(STORAGE_KEYS.motion, next);
  setChoice(next);
};
/** TVs are slow more often than not, so they climb from the bottom instead of stuttering first. */
export const startLow = () => setMeasured('low');
/** How much this device draws. */
export const motion = () => {
  const chosen = choice();
  return chosen === 'auto' ? measured() : chosen;
};
export const measureFrame = createPacer(motion, setMeasured);
