import type { Character } from '../../src/shared/band/characters';
import type { Arms } from './body';

/** What only the builder needs to know about a singer. */
type Design = {
  /** Of the roots and of the tips. */
  hair: [string, string];
  /** Of the lids. By default, a darker skin. */
  shadow?: string;
  /** With lashes and thin brows. */
  lashes: boolean;
  /** How much the outer corner of the eyes goes up, in radians. */
  tilt: number;
  arms: Arms;
};

export const DESIGNS: Record<Character['id'], Design> = {
  gala: { hair: ['#0b0807', '#3d2a20'], lashes: false, tilt: 0.07, arms: { kind: 'long', cloth: '#1d1e29', cuff: '#f6efe2' } },
  balada: { hair: ['#35101f', '#d8603c'], shadow: '#743fcc', lashes: true, tilt: 0.07, arms: { kind: 'bare', jewels: 'three bracelets' } },
  pop: { hair: ['#b01f7e', '#ff8ad4'], shadow: '#7a2bd0', lashes: true, tilt: 0.02, arms: { kind: 'bare', jewels: 'hoop' } },
  disco: { hair: ['#1a0b07', '#5a3018'], lashes: false, tilt: 0.1, arms: { kind: 'long', cloth: '#ece6da', cuff: '#6a2bc2' } },
  tropical: { hair: ['#2a1206', '#8a4f22'], lashes: false, tilt: -0.1, arms: { kind: 'short', cloth: '#0fa08c' } },
  cabaret: { hair: ['#08060f', '#43356e'], shadow: '#0d8f86', lashes: true, tilt: 0.15, arms: { kind: 'bare', jewels: 'two bracelets' } },
  rockera: { hair: ['#7a1408', '#ff5b22'], shadow: '#c2246a', lashes: true, tilt: 0.16, arms: { kind: 'leather' } },
  urbano: { hair: ['#0d0807', '#3d2618'], lashes: false, tilt: 0.03, arms: { kind: 'long', cloth: '#3454e0', cuff: '#ffcf2b', thick: true } },
};
