/**
 * Adds to the public catalog which notes each song uses, in no order, and about how high it is sung, from the UltraStar files of a folder.
 * bun tools/pitch-hints.ts songs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseChart } from '../src/game/chart';
import { encodePitchLevels, encodePitchMasks } from '../src/game/pitchHints';
import type { Song } from '../src/game/songs';

const CATALOG = 'public/songs/index.json';
const folder = process.argv[2];

const charts = new Map(
  readdirSync(folder).flatMap((file) => {
    const video = file.match(/\[([\w-]{11})\]\.txt$/)?.[1];
    return video ? [[video, join(folder, file)] as const] : [];
  }),
);

const songs: Song[] = JSON.parse(readFileSync(CATALOG, 'utf8'));
const lines = songs.map((song) => {
  const file = charts.get(song.youtube_video_id);
  if (file) {
    const notes = parseChart(readFileSync(file, 'utf8')).phrases.flatMap((phrase) => phrase.notes);
    song.pitch_class_masks = encodePitchMasks(notes, song.shift ?? 0);
    song.pitch_levels = encodePitchLevels(notes, song.shift ?? 0);
  }
  const fields = Object.entries(song).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  return `  {${fields.join(', ')}}`;
});
writeFileSync(CATALOG, `[\n${lines.join(',\n')}\n]\n`);
console.log(`${songs.filter((song) => song.pitch_class_masks).length} of ${songs.length} songs have pitch hints`);
