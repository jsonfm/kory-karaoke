import { parseChart } from '../game/chart';
import { lrcToUltraStar } from '../game/lrc';
import type { Song } from '../game/songs';
import type { NewTurn } from './protocol';
import { STORAGE_KEYS } from './storageKeys';
import { unzipCharts } from './unzip';

/** Value of `Song.chart` for songs whose chart is stored on this device. */
const IMPORTED = 'imported';

export type ImportResult = { added: Song[]; errors: string[] };

type Stored = { song: Song; text: string };

/** Phones still hold songs imported when the YouTube ids were called `video` and `cover`. */
type OldSong = Omit<Song, 'youtube_video_id' | 'youtube_cover_id'> & { video: string; cover: string };

function upgrade(song: Song | OldSong): Song {
  if (!('video' in song)) return song;
  const { video, cover, ...rest } = song;
  return { ...rest, youtube_video_id: video, youtube_cover_id: cover };
}

const read = <T>(key: string): Record<string, T> => JSON.parse(localStorage.getItem(key) ?? '{}');
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

const plain = (text: string) => text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function decodeText(bytes: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Many old UltraStar files were saved on Windows
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** A .txt is one song. A .zip holds many, in any folder structure. */
async function readCharts(file: File): Promise<[name: string, text: string][]> {
  const bytes = await file.arrayBuffer();
  const charts: [string, ArrayBuffer][] = /\.zip$/i.test(file.name) ? await unzipCharts(bytes) : [[file.name, bytes]];
  return charts.map(([name, content]) => [name, decodeText(content)]);
}

function toSong(text: string, catalog: Song[]): Song {
  const chart = parseChart(text);
  const known = catalog.find((song) => plain(song.title) === plain(chart.title) && plain(song.artist) === plain(chart.artist));
  const video = chart.video ?? known?.youtube_video_id;
  if (!video) throw new Error(`"${chart.title}" no dice qué video de YouTube usa. Agrégale la línea #VIDEOURL: con el enlace.`);
  return {
    id: known?.id ?? plain(chart.artist + chart.title),
    title: known?.title ?? chart.title,
    artist: known?.artist ?? chart.artist,
    youtube_video_id: video,
    youtube_cover_id: known?.youtube_cover_id ?? video,
  };
}

/** Stores the charts on this device only. A song already in the catalog gains its notes. */
export async function importCharts(files: Iterable<File>, catalog: Song[]): Promise<ImportResult> {
  const added: Record<string, Stored> = {};
  const errors: string[] = [];
  const attempt = async (name: string, action: () => void | Promise<void>) => {
    try {
      await action();
    } catch (error) {
      errors.push(`${name}: ${(error as Error).message}`);
    }
  };
  for (const file of files) {
    await attempt(file.name, async () => {
      for (const [name, text] of await readCharts(file)) {
        await attempt(name, () => {
          const song = toSong(text, catalog);
          added[song.id] = { song, text };
        });
      }
    });
  }
  try {
    write(STORAGE_KEYS.importedCharts, { ...read<Stored>(STORAGE_KEYS.importedCharts), ...added });
  } catch {
    return { added: [], errors: ['No caben tantas letras en este dispositivo. No se guardó ninguna.'] };
  }
  return { added: Object.values(added).map(({ song }) => song), errors };
}

export const clearImported = () => localStorage.removeItem(STORAGE_KEYS.importedCharts);

/** The catalog plus the imported songs. */
export function withImported(catalog: Song[]): Song[] {
  const imported = Object.values(read<{ song: Song | OldSong }>(STORAGE_KEYS.importedCharts)).map(({ song }) => ({ ...upgrade(song), chart: IMPORTED }));
  const ids = new Set(catalog.map((song) => song.id));
  return [
    ...catalog.map((song) => imported.find(({ id }) => id === song.id) ?? song),
    ...imported.filter(({ id }) => !ids.has(id)),
  ];
}

export const isImported = (song: Song) => song.chart === IMPORTED;

export type SongFilter = { query: string; artist: string; scored: boolean; imported: boolean };
export const NO_FILTER: SongFilter = { query: '', artist: '', scored: false, imported: false };

/** Every searched word must be in the title or artist, ignoring accents and order. */
export function filterSongs(songs: Song[], { query, artist, scored, imported }: SongFilter): Song[] {
  const words = query.split(/\s+/).map(plain);
  return songs.filter((song) => {
    const text = `${plain(song.title)} ${plain(song.artist)}`;
    return (
      words.every((word) => text.includes(word)) &&
      (!artist || song.artist === artist) &&
      (!scored || song.chart !== undefined) &&
      (!imported || isImported(song))
    );
  });
}

/** Notes and lyrics of a song. Fetched only when it is picked. */
export async function chartText(song: Song): Promise<string | null> {
  const stored = read<Stored>(STORAGE_KEYS.importedCharts)[song.id];
  if (stored) return stored.text;
  const source = song.chart ?? (song.lrclib_id && `https://lrclib.net/api/get/${song.lrclib_id}`);
  if (!source) return null;
  const response = await fetch(source).catch(() => null);
  if (!response?.ok) throw new Error('No se pudo descargar la letra. Revisa la conexión a internet.');
  return song.chart ? response.text() : lrcToUltraStar((await response.json()).syncedLyrics);
}

export const savedShift = (song: Song) => read<number>(STORAGE_KEYS.lyricsShifts)[song.id] ?? song.shift ?? 0;
export const saveShift = (song: Song, ms: number) => write(STORAGE_KEYS.lyricsShifts, { ...read<number>(STORAGE_KEYS.lyricsShifts), [song.id]: ms });

/** Everything the TV needs to play a song. Downloads its lyrics. */
export const newTurn = async (song: Song, singers: number[]): Promise<NewTurn> => ({
  song: { ...song },
  chart: await chartText(song),
  shift: savedShift(song),
  singers,
});
