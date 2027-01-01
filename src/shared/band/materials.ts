/** What each part of a singer is made of. The models store the position in this list. */
export const MATERIALS = [
  'grip', 'skin', 'hair', 'gold', 'cloth', 'trim', 'shoe', 'white', 'lens', 'straw', 'sequins', 'floral', 'feathers',
] as const;
export type Material = (typeof MATERIALS)[number];
