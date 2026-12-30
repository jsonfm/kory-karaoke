import { expect, test, vi } from 'vitest';
import { chartText, clearImported, filterSongs, importCharts, withImported } from './library';
import type { Song } from '../game/songs';
import songsZip from './fixtures/songs.zip?url&inline';

const song = (title: string, artist: string, chart?: string): Song => ({ id: title, title, artist, youtube_video_id: '', youtube_cover_id: '', chart });
const SONGS = [
  song('Rayando el sol', 'Maná'),
  song('Lágrimas desordenadas', 'Melendi'),
  song('Re: Your Brains', 'Jonathan Coulton', 'songs/re-your-brains.txt'),
  song('夜に駆ける', 'YOASOBI'),
];
const ALL = { query: '', artist: '', scored: false, imported: false };
const titles = (filter: Partial<typeof ALL>) => filterSongs(SONGS, { ...ALL, ...filter }).map(({ title }) => title);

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
});

test('a .zip imports many songs and reports which ones failed', async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
  const published = [song('Rayando el sol', 'Maná')];
  // Made on a Mac: nested folders, a cover and the hidden files macOS adds
  const zip = new File([await (await fetch(songsZip)).arrayBuffer()], 'songs.zip');

  const { added, errors } = await importCharts([zip, new File(['no'], 'broken.zip')], published);

  expect(added.map(({ title, youtube_video_id }) => [title, youtube_video_id]).sort()).toEqual([
    ['Canción nueva', '4B-o8H7xDSk'],
    ['Rayando el sol', 'EDkQB9b3cBw'],
  ]);
  expect(errors.map((error) => error.split(':')[0]).sort()).toEqual(['broken.zip', 'empty.txt', 'no-video.txt']);
  const songs = withImported(published);
  expect(songs).toHaveLength(2);
  expect(await chartText(songs[1])).toContain('#TITLE:Canción nueva');

  clearImported();
  expect(withImported(published)).toEqual(published);
});

test('songs imported with the old field names keep their video and cover', () => {
  const old = { id: 'x', title: 'Vieja', artist: 'Nadie', video: '4B-o8H7xDSk', cover: 'EDkQB9b3cBw' };
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ x: { song: old, text: '' } }) });

  expect(withImported([])).toEqual([
    { id: 'x', title: 'Vieja', artist: 'Nadie', youtube_video_id: '4B-o8H7xDSk', youtube_cover_id: 'EDkQB9b3cBw', chart: 'imported' },
  ]);
});
