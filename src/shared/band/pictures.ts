import type { Character } from './characters';

const urls = (files: Record<string, string>) => (name: string) => files[`./pictures/${name}.webp`];
const picture = urls(import.meta.glob<string>('./pictures/*.webp', { query: '?url', import: 'default', eager: true }));

/** Whole body, for devices that cannot draw it in 3D. */
export const pictureOf = (character: Character) => picture(character.id);

/** Three heads in a row: quiet, singing and with the glasses of a full power. */
export const facesOf = (character: Character) => picture(`${character.id}-faces`);

/** What the materials of the 3D singers look up. */
export const tilesOf = (name: 'lights' | 'surfaces') => picture(name);
