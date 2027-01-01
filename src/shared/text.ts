import type { Rating } from '../game/scoring';
import { t } from './language';
import type { VideoError } from './protocol';

/** `judged` counts phrases, so two in a row never get the same word and every screen shows the same one. */
export const ratingWord = (rating: Rating, judged: number) => t().ratingWords[rating][judged % t().ratingWords[rating].length];

/** 75 becomes "1:15". */
export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export const formatPoints = (score: number) => String(score).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** "Ana", "Ana y Luis", "Ana, Luis y Sol". */
export const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${t().and} ${names[names.length - 1]}`;

export const turnSingers = (names: string[]) => (names.length ? joinNames(names) : t().turns.openToAll);

export function videoErrorText(error: VideoError) {
  const known: Partial<Record<VideoError, string>> = t().videoErrors;
  return known[error] ?? t().unknownVideoError(error);
}

/** Letters in the longest word, which sets how large a text can be before it breaks a word. */
export const longestWord = (text: string) => Math.max(...text.split(' ').map((word) => word.length));
