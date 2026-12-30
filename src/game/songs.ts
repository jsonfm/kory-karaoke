export const LANGUAGES = { es: 'Español', en: 'Inglés', it: 'Italiano', pt: 'Portugués' };
export type Language = keyof typeof LANGUAGES;

export const GENRES = {
  bachata: 'Bachata',
  ballad: 'Balada',
  electronic: 'Electrónica',
  pop: 'Pop',
  regional_mexican: 'Regional mexicana',
  rock: 'Rock',
  sertanejo: 'Sertanejo',
  vallenato: 'Vallenato',
};
export type Genre = keyof typeof GENRES;

export type Song = {
  id: string;
  title: string;
  artist: string;
  /** Unknown for songs outside the catalog. */
  language?: Language;
  /** Unknown for songs outside the catalog. */
  genre?: Genre;
  /** YouTube video to play. */
  youtube_video_id: string;
  /** YouTube video whose thumbnail is the album cover. */
  youtube_cover_id: string;
  /** Where the notes and lyrics are. Singing to them is scored by pitch. */
  chart?: string;
  /** Id of the synced lyrics on lrclib.net. They have no notes, so only rhythm is scored. */
  lrclib_id?: number;
  /** Milliseconds the singing in the video lags behind the lyrics. */
  shift?: number;
};

export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  const match = text.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/);
  return match ? match[1] : null;
}

export const loadCatalog = (): Promise<Song[]> => fetch('songs/index.json').then((response) => response.json());

export const smallCover = (song: Song) => `https://i.ytimg.com/vi/${song.youtube_cover_id}/mqdefault.jpg`;
export const largeCover = (song: Song) => `https://i.ytimg.com/vi/${song.youtube_cover_id}/maxresdefault.jpg`;

/** Song outside the catalog. If YouTube does not give the title now, it does once the video starts. */
export async function songFromVideo(video: string): Promise<Song> {
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=https://youtu.be/${video}`).catch(() => null);
  if (response && [400, 401, 403, 404].includes(response.status)) {
    throw new Error('Ese video no existe o su dueño no permite usarlo fuera de YouTube.');
  }
  const { title, author_name } = response?.ok ? await response.json() : { title: 'Video de YouTube', author_name: '' };
  return { id: '', title, artist: author_name, youtube_video_id: video, youtube_cover_id: video };
}
