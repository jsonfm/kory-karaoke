import { parseChart } from '../game/chart';
import { lrcToUltraStar } from '../game/lrc';
import type { Genre, Language, Song } from '../game/songs';
import type { ImportedSong, NewTurn } from './protocol';
import { STORAGE_KEYS } from './storageKeys';
import { unzipCharts } from './unzip';

/** Value of `Song.chart` for songs whose chart is on the TV. */
const IMPORTED = 'imported';

export type ImportResult = { added: ImportedSong[]; errors: string[] };

/** Phones still hold songs imported when the YouTube ids were called `video` and `cover`. */
type OldSong = Omit<Song, 'youtube_video_id' | 'youtube_cover_id'> & { video: string; cover: string };

function upgrade(song: Song | OldSong): Song {
  if (!('video' in song)) return { ...song, chart: IMPORTED };
  const { video, cover, ...rest } = song;
  return { ...rest, youtube_video_id: video, youtube_cover_id: cover, chart: IMPORTED };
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
    chart: IMPORTED,
  };
}

export const savedSongs = (): ImportedSong[] =>
  Object.values(read<{ song: Song | OldSong; text: string }>(STORAGE_KEYS.importedCharts)).map(({ song, text }) => ({ song: upgrade(song), text }));

export const saveSongs = (songs: ImportedSong[]) =>
  write(STORAGE_KEYS.importedCharts, Object.fromEntries(songs.map((imported) => [imported.song.id, imported])));

/** A song replaces the one with the same id. */
export function mergeSongs(songs: ImportedSong[], added: ImportedSong[]): ImportedSong[] {
  const ids = new Set(added.map(({ song }) => song.id));
  return [...songs.filter(({ song }) => !ids.has(song.id)), ...added];
}

/** Saves the songs on this device. A song already in the catalog gains its notes. */
export async function importCharts(files: Iterable<File>, catalog: Song[]): Promise<ImportResult> {
  let added: ImportedSong[] = [];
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
          added = mergeSongs(added, [{ song: toSong(text, catalog), text }]);
        });
      }
    });
  }
  try {
    saveSongs(mergeSongs(savedSongs(), added));
  } catch {
    return { added: [], errors: ['No caben tantas letras en este dispositivo. No se guardó ninguna.'] };
  }
  // The new notes have other times, so an old adjustment would move them out of place
  const shifts = read<number>(STORAGE_KEYS.lyricsShifts);
  for (const { song } of added) delete shifts[shiftKey(song)];
  write(STORAGE_KEYS.lyricsShifts, shifts);
  return { added, errors };
}

export const clearImported = () => localStorage.removeItem(STORAGE_KEYS.importedCharts);

/** The catalog plus the imported songs. */
export function withImported(catalog: Song[], imported: Song[]): Song[] {
  const ids = new Set(catalog.map((song) => song.id));
  return [
    ...catalog.map((song) => {
      const own = imported.find(({ id }) => id === song.id);
      return own ? { ...own, language: song.language, genre: song.genre } : song;
    }),
    ...imported.filter(({ id }) => !ids.has(id)),
  ];
}

/** Artists from A to Z, and the songs of each one too. */
export const sortSongs = (songs: Song[]) =>
  [...songs].sort((a, b) => a.artist.localeCompare(b.artist, 'es') || a.title.localeCompare(b.title, 'es'));

export const isImported = (song: Song) => song.chart === IMPORTED;

export type SongFilter = { query: string; artist: string; language: Language | ''; genre: Genre | ''; scored: boolean; imported: boolean };
export const NO_FILTER: SongFilter = { query: '', artist: '', language: '', genre: '', scored: false, imported: false };

/** Every searched word must be in the title or artist, ignoring accents and order. */
export function filterSongs(songs: Song[], { query, artist, language, genre, scored, imported }: SongFilter): Song[] {
  const words = query.split(/\s+/).map(plain);
  return songs.filter((song) => {
    const text = `${plain(song.title)} ${plain(song.artist)}`;
    return (
      words.every((word) => text.includes(word)) &&
      (!artist || song.artist === artist) &&
      (!language || song.language === language) &&
      (!genre || song.genre === genre) &&
      (!scored || song.chart !== undefined) &&
      (!imported || isImported(song))
    );
  });
}

/** Notes and lyrics of a song. Fetched only when it is picked. The TV adds those of imported songs. */
export async function chartText(song: Song): Promise<string | null> {
  if (isImported(song)) return null;
  const source = song.chart ?? (song.lrclib_id && `https://lrclib.net/api/get/${song.lrclib_id}`);
  if (!source) return null;
  const response = await fetch(source).catch(() => null);
  if (!response?.ok) throw new Error('No se pudo descargar la letra. Revisa la conexión a internet.');
  return song.chart ? response.text() : lrcToUltraStar((await response.json()).syncedLyrics);
}

/** The published lyrics and the imported notes of a song have different times. */
const shiftKey = (song: Song) => (isImported(song) ? `${song.id}/${IMPORTED}` : song.id);
export const savedShift = (song: Song) => read<number>(STORAGE_KEYS.lyricsShifts)[shiftKey(song)] ?? song.shift ?? 0;
export const saveShift = (song: Song, ms: number) => write(STORAGE_KEYS.lyricsShifts, { ...read<number>(STORAGE_KEYS.lyricsShifts), [shiftKey(song)]: ms });

/** Everything the TV needs to play a song. Downloads its lyrics. */
export const newTurn = async (song: Song, singers: number[]): Promise<NewTurn> => ({
  song: { ...song },
  chart: await chartText(song),
  shift: savedShift(song),
  singers,
});
