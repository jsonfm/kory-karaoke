import { expect, test } from 'vitest';
import songs from '../../public/songs/index.json';
import type { Song } from '../game/songs';
import { songColor } from './songColor';

test('no color takes over the catalog', () => {
  const counts = new Map<string, number>();
  for (const song of songs as Song[]) counts.set(songColor(song), (counts.get(songColor(song)) ?? 0) + 1);
  expect(Math.max(...counts.values())).toBeLessThan(songs.length / 3);
});
