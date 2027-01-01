import type { Arms } from './acting';

/** How a face is when nothing happens. Lids go from -1, closed, to 1, wide open. Brows are a height over the eyes. */
export type Face = { lids: [number, number]; gaze: [number, number]; brows: [number, number] };

export type Character = {
  id: 'gala' | 'balada' | 'pop' | 'disco' | 'tropical' | 'cabaret' | 'rockera' | 'urbano';
  /** Of the person who sings with it, in the whole app. */
  color: string;
  skin: string;
  /** Color of the iris, outside and near the pupil. */
  eyes: { colors: [string, string]; size: number };
  face: Face;
  /** How it stands. */
  arms: Arms;
};

/** One per singer, in order of arrival. */
export const BAND: Character[] = [
  {
    id: 'gala', color: '#ff5d73', skin: '#ff4058', eyes: { colors: ['#86d451', '#0f4023'], size: 1 },
    face: { lids: [0.44, 0.62], gaze: [0.16, 0.02], brows: [0.57, 0.63] },
    arms: [-0.98, 1.02, 0.2, -1.3, 1.46, 0.38, 1.02, 1.3, 0.15, 1.42, 1.86, 0.3],
  },
  {
    id: 'pop', color: '#43d3ff', skin: '#2fc3ea', eyes: { colors: ['#ffc845', '#7a2a08'], size: 1.07 },
    face: { lids: [0.95, 0.95], gaze: [0.05, 0.12], brows: [0.64, 0.66] },
    arms: [-0.98, 1.02, 0.2, -1.3, 1.46, 0.38, 0.98, 1.02, 0.2, 1.3, 1.46, 0.38],
  },
  {
    id: 'urbano', color: '#6fe37c', skin: '#3ccb68', eyes: { colors: ['#9a5a30', '#2a0f05'], size: 1 },
    face: { lids: [0.44, 0.44], gaze: [0.14, 0], brows: [0.51, 0.56] },
    arms: [-0.96, 0.92, 0.24, -1.34, 0.98, 0.5, 0.98, 1.12, 0.2, 1.38, 1.5, 0.36],
  },
  {
    id: 'balada', color: '#a98bff', skin: '#a07cff', eyes: { colors: ['#4fd6c4', '#0c3350'], size: 1 },
    face: { lids: [0.5, 0.5], gaze: [-0.1, 0.05], brows: [0.63, 0.63] },
    arms: [-0.98, 1.02, 0.2, -1.3, 1.46, 0.38, 0.88, 0.84, 0.32, 0.42, 1, 0.72],
  },
  {
    id: 'disco', color: '#ff8a2b', skin: '#ff962b', eyes: { colors: ['#a8683a', '#2a0d04'], size: 0.98 },
    face: { lids: [0.42, 0.42], gaze: [-0.12, 0.02], brows: [0.55, 0.55] },
    arms: [-0.98, 0.92, 0.18, -1.36, 1.14, 0.42, 0.96, 1.42, 0.15, 1.34, 1.98, 0.28],
  },
  {
    id: 'cabaret', color: '#ff9fe5', skin: '#f583d2', eyes: { colors: ['#4aa8ff', '#0a1f66'], size: 1 },
    face: { lids: [0.38, 0.52], gaze: [0.14, 0.03], brows: [0.62, 0.66] },
    arms: [-0.98, 0.98, 0.2, -1.4, 1.1, 0.4, 0.98, 1.08, 0.2, 1.38, 1.46, 0.36],
  },
  {
    id: 'tropical', color: '#6e9cff', skin: '#3d86ff', eyes: { colors: ['#c98a3c', '#3a1505'], size: 0.96 },
    face: { lids: [0.72, 0.72], gaze: [0.1, 0.06], brows: [0.56, 0.56] },
    arms: [-0.98, 0.98, 0.2, -1.36, 1.3, 0.4, 1, 1.16, 0.15, 1.4, 1.68, 0.3],
  },
  {
    id: 'rockera', color: '#ffcf2b', skin: '#ffcf2b', eyes: { colors: ['#a274ff', '#25095e'], size: 1 },
    face: { lids: [0.48, 0.66], gaze: [-0.14, 0.03], brows: [0.6, 0.67] },
    arms: [-1, 1.26, 0.15, -1.4, 1.84, 0.3, 0.9, 0.86, 0.3, 0.5, 0.96, 0.74],
  },
];

/** The leader, who speaks for the app when nobody sings. */
export const KORY = BAND[0];

export const characterOf = (color: string) => BAND.find((character) => character.color === color) ?? KORY;
