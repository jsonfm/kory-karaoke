const QUIETEST_DB = -60;
const LOUDEST_DB = -12;
/** Room noise stays below this level. */
const QUIET = 0.3;
const LOUD = 0.9;

/** From 0 to 1. In decibels, because a voice held away from the phone barely moves a linear scale. */
export const loudness = (volume: number) =>
  Math.min(1, Math.max(0, (20 * Math.log10(volume) - QUIETEST_DB) / (LOUDEST_DB - QUIETEST_DB)));
export const decibels = (level: number) => Math.round(QUIETEST_DB + level * (LOUDEST_DB - QUIETEST_DB));
/** How much a level moves a singer, from 0 to 1. */
export const strength = (level: number) => Math.min(1, Math.max(0, (level - QUIET) / (LOUD - QUIET)));
