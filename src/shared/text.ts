import type { Rating } from '../game/scoring';

export const RATING_LABELS: Record<Rating, string> = { perfect: '¡Perfecto!', good: 'Bien', miss: 'Uy' };

/** 75 becomes "1:15". */
export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export const formatPoints = (score: number) => String(score).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** "Ana", "Ana y Luis", "Ana, Luis y Sol". */
export const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;

export const turnSingers = (names: string[]) => (names.length ? joinNames(names) : 'Canta quien quiera');
