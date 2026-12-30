import type { Rating } from '../game/scoring';

const RATING_WORDS: Record<Rating, string[]> = {
  perfect: ['¡Hermoso!', '¡Qué voz!', '¡Perfecto!', '¡Me derrito!', '¡Otra, otra!', '¡Divino!', '¡Piel de gallina!'],
  good: ['¡Bien!', '¡Eso!', '¡Así se canta!', '¡Con ganas!', '¡Qué lindo!', '¡Dale!'],
  miss: ['Uy', 'Casi', '¿Y eso?', 'Tú sigue', 'Ups', 'La que sigue'],
};
/** `judged` counts phrases, so two in a row never get the same word and every screen shows the same one. */
export const ratingWord = (rating: Rating, judged: number) => RATING_WORDS[rating][judged % RATING_WORDS[rating].length];

/** 75 becomes "1:15". */
export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export const formatPoints = (score: number) => String(score).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** "Ana", "Ana y Luis", "Ana, Luis y Sol". */
export const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;

export const turnSingers = (names: string[]) => (names.length ? joinNames(names) : 'Abierta a todos');

/** Letters in the longest word, which sets how large a text can be before it breaks a word. */
export const longestWord = (text: string) => Math.max(...text.split(' ').map((word) => word.length));
