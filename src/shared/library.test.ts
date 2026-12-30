import { expect, test, vi } from 'vitest';
import { clearImported, filterSongs, importCharts, newTurn, NO_FILTER, savedShift, savedSongs, saveShift, sortSongs, withImported, type SongFilter } from './library';
import type { Song } from '../game/songs';
import songsZip from './fixtures/songs.zip?url&inline';

const song = (title: string, artist: string, chart?: string): Song => ({ id: title, title, artist, youtube_video_id: '', youtube_cover_id: '', chart });
const SONGS: Song[] = [
  { ...song('Rayando el sol', 'Maná'), language: 'es', genre: 'rock' },
  song('Lágrimas desordenadas', 'Melendi'),
  song('Re: Your Brains', 'Jonathan Coulton', 'songs/re-your-brains.txt'),
  song('夜に駆ける', 'YOASOBI'),
];
const titles = (filter: Partial<SongFilter>) => filterSongs(SONGS, { ...NO_FILTER, ...filter }).map(({ title }) => title);

test('searches title and artist ignoring accents, punctuation and order', () => {
  expect(titles({ query: ' sol mana ' })).toEqual(['Rayando el sol']);
  expect(titles({ query: 'LAGRIMAS' })).toEqual(['Lágrimas desordenadas']);
  expect(titles({ query: 're: your' })).toEqual(['Re: Your Brains']);
  expect(titles({ query: '夜に' })).toEqual(['夜に駆ける']);
  expect(titles({ query: '  ' })).toHaveLength(SONGS.length);
});

test('filters combine with the search', () => {
  expect(titles({ scored: true })).toEqual(['Re: Your Brains']);
  expect(titles({ scored: true, artist: 'Maná' })).toEqual([]);
  expect(titles({ query: 'sol', artist: 'Maná' })).toEqual(['Rayando el sol']);
  expect(titles({ language: 'es' })).toEqual(['Rayando el sol']);
  expect(titles({ language: 'es', scored: true })).toEqual([]);
  expect(titles({ language: 'es', genre: 'rock' })).toEqual(['Rayando el sol']);
  expect(titles({ language: 'es', genre: 'pop' })).toEqual([]);
});

test('songs go from A to Z by artist and then by title, with accents in their place', () => {
  const songs = [song('Yo quisiera', 'Reik'), song('Óleo', 'Reik'), song('Creo en ti', 'Reik'), song('Fuiste tú', 'Zoé'), song('Ella', 'Ángela')];
  expect(sortSongs(songs).map(({ title }) => title)).toEqual(['Ella', 'Creo en ti', 'Óleo', 'Yo quisiera', 'Fuiste tú']);
});

function stubStorage() {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
}
const catalogWithImported = (published: Song[]) => withImported(published, savedSongs().map(({ song }) => song));
const ultraStar = (title: string, start: number) => new File([`#TITLE:${title}\n#ARTIST:Maná\n#VIDEOURL:https://youtu.be/EDkQB9b3cBw\n#BPM:300\n: ${start} 4 0 Sol\nE`], 'song.txt');

test('a .zip imports many songs and reports which ones failed', async () => {
  stubStorage();
  const published = [song('Rayando el sol', 'Maná')];
  // Made on a Mac: nested folders, a cover and the hidden files macOS adds
  const zip = new File([await (await fetch(songsZip)).arrayBuffer()], 'songs.zip');

  const { added, errors } = await importCharts([zip, new File(['no'], 'broken.zip')], published);

  expect(added.map(({ song }) => [song.title, song.youtube_video_id]).sort()).toEqual([
    ['Canción nueva', '4B-o8H7xDSk'],
    ['Rayando el sol', 'EDkQB9b3cBw'],
  ]);
  expect(errors.map((error) => error.split(':')[0]).sort()).toEqual(['broken.zip', 'empty.txt', 'no-video.txt']);
  expect(catalogWithImported(published).map(({ title, chart }) => [title, chart])).toEqual([['Rayando el sol', 'imported'], ['Canción nueva', 'imported']]);
  expect(savedSongs().find(({ song }) => song.title === 'Canción nueva')!.text).toContain('#TITLE:Canción nueva');

  clearImported();
  expect(catalogWithImported(published)).toEqual(published);
});

test('importing a song again replaces it and forgets its lyrics adjustment', async () => {
  stubStorage();
  const published: Song[] = [{ ...song('Rayando el sol', 'Maná'), shift: 4700, language: 'es', genre: 'rock' }];
  saveShift(published[0], 300);
  await importCharts([ultraStar('Rayando el sol', 1)], published);
  const [imported] = catalogWithImported(published);
  expect(imported).toMatchObject({ language: 'es', genre: 'rock' });
  expect(savedShift(imported)).toBe(0);
  saveShift(imported, 500);
  expect([savedShift(imported), savedShift(published[0])]).toEqual([500, 300]);

  await importCharts([ultraStar('Rayando el sol', 9)], published);
  expect(savedSongs()).toHaveLength(1);
  expect(savedSongs()[0].text).toContain(': 9 4 0');
  expect(savedShift(imported)).toBe(0);
});

test('the turn of an imported song leaves the notes to the TV', async () => {
  stubStorage();
  const { added } = await importCharts([ultraStar('Rayando el sol', 1)], []);
  expect((await newTurn(added[0].song, [])).chart).toBeNull();
});

test('songs imported with the old field names keep their video and cover', () => {
  const old = { id: 'x', title: 'Vieja', artist: 'Nadie', video: '4B-o8H7xDSk', cover: 'EDkQB9b3cBw' };
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ x: { song: old, text: '' } }) });

  expect(catalogWithImported([])).toEqual([
    { id: 'x', title: 'Vieja', artist: 'Nadie', youtube_video_id: '4B-o8H7xDSk', youtube_cover_id: 'EDkQB9b3cBw', chart: 'imported' },
  ]);
});
