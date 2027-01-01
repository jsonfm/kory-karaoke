import type { HEADS, OUTFITS } from '../../../tools/characters/shapes';
import type { Material } from './materials';

/** How a face is when nothing happens. Lids go from -1, closed, to 1, wide open. Brows are a height over the eyes. */
export type Face = { lids: [number, number]; gaze: [number, number]; brows: [number, number]; lidTilt: number };

export type Character = {
  id: 'balada' | 'rock' | 'pop' | 'disco' | 'tropical' | 'cabaret' | 'electro' | 'urbano';
  /** Of the person who sings with it, in the whole app. */
  color: string;
  hair: keyof typeof HEADS;
  outfit: keyof typeof OUTFITS;
  colors: Partial<Record<Material, string>>;
  /** From the shoulder. `short` ones end at the elbow. */
  sleeves: 'none' | 'short' | 'long' | 'thick';
  face: Face;
  pose: 'up' | 'sky' | 'hip' | 'open';
};

/** One per singer, in order of arrival. No white or yellow: those are the notes and the power. */
export const BAND: Character[] = [
  {
    id: 'rock', color: '#ff5d73', hair: 'quiff', outfit: 'rock', sleeves: 'long', pose: 'sky',
    colors: { skin: '#ff3f58', hair: '#2b2430', cloth: '#272029', trim: '#eeece6', shoe: '#c01f38' },
    face: { lids: [0.18, 0.42], gaze: [0.2, 0], brows: [0.55, 0.68], lidTilt: -0.12 },
  },
  {
    id: 'pop', color: '#43d3ff', hair: 'buns', outfit: 'tutu', sleeves: 'none', pose: 'up',
    colors: { skin: '#43d3ff', hair: '#ff4fa3', cloth: '#ff7ac0', trim: '#ffe14a', shoe: '#ff4fa3' },
    face: { lids: [0.85, 0.85], gaze: [0.02, 0.08], brows: [0.63, 0.66], lidTilt: 0 },
  },
  {
    id: 'urbano', color: '#6fe37c', hair: 'cap', outfit: 'hoodie', sleeves: 'thick', pose: 'open',
    colors: { skin: '#5fdc6c', hair: '#2b2f8f', cloth: '#4046c8', trim: '#ffd23f', shoe: '#f2f2f2' },
    face: { lids: [0.1, 0.1], gaze: [-0.2, 0], brows: [0.6, 0.62], lidTilt: 0 },
  },
  {
    id: 'balada', color: '#a98bff', hair: 'long', outfit: 'sequins', sleeves: 'none', pose: 'hip',
    colors: { skin: '#9a78ff', hair: '#2a1430', sequins: '#ffc53a', shoe: '#ffc53a' },
    face: { lids: [0.05, 0.05], gaze: [-0.12, 0.1], brows: [0.6, 0.6], lidTilt: 0 },
  },
  {
    id: 'disco', color: '#ff8a2b', hair: 'afro', outfit: 'disco', sleeves: 'long', pose: 'sky',
    colors: { skin: '#ff8a2b', hair: '#3a1c22', cloth: '#efece4', trim: '#7a2fd0', shoe: '#7a2fd0' },
    face: { lids: [0.4, 0.4], gaze: [-0.25, 0.04], brows: [0.63, 0.66], lidTilt: 0 },
  },
  {
    id: 'cabaret', color: '#ff9fe5', hair: 'bob', outfit: 'cabaret', sleeves: 'none', pose: 'open',
    colors: { skin: '#ff86dc', hair: '#2a2533', cloth: '#16806e', feathers: '#ffe9f4', shoe: '#16806e' },
    face: { lids: [0.12, 0.12], gaze: [0.28, 0.04], brows: [0.63, 0.66], lidTilt: 0.08 },
  },
  {
    id: 'tropical', color: '#6e9cff', hair: 'hat', outfit: 'floral', sleeves: 'short', pose: 'up',
    colors: { skin: '#5a8bff', hair: '#c01f38', floral: '#0f8f86', trim: '#ff5a3c', shoe: '#e8a53a' },
    face: { lids: [0.3, 0.3], gaze: [0.02, 0.12], brows: [0.6, 0.62], lidTilt: 0 },
  },
  {
    id: 'electro', color: '#1fc7a6', hair: 'ponytail', outfit: 'jumpsuit', sleeves: 'long', pose: 'hip',
    colors: { skin: '#1fc7a6', hair: '#ff6a2b', cloth: '#2a1a5e', trim: '#ff5db0', shoe: '#ff5db0' },
    face: { lids: [0.65, 0.65], gaze: [-0.08, 0.14], brows: [0.63, 0.66], lidTilt: 0 },
  },
];

/** The leader, who speaks for the app when nobody sings. */
export const KORY = BAND[0];

export const characterOf = (color: string) => BAND.find((character) => character.color === color) ?? KORY;
