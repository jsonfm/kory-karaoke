export type Song = {
  id: string;
  title: string;
  artist: string;
  /** YouTube video to play. */
  video: string;
  /** YouTube video whose thumbnail is the album cover. */
  cover: string;
  /** Where the notes and lyrics are. Singing to them is scored by pitch. */
  chart?: string;
  /** Id of the synced lyrics on lrclib.net. They have no notes, so only rhythm is scored. */
  lyrics?: number;
  /** Milliseconds the singing in `video` lags behind the lyrics. */
  shift?: number;
};

export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  const match = text.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/);
  return match ? match[1] : null;
}

export const loadCatalog = (): Promise<Song[]> => fetch('songs/index.json').then((response) => response.json());

export const smallCover = (song: Song) => `https://i.ytimg.com/vi/${song.cover}/mqdefault.jpg`;
export const largeCover = (song: Song) => `https://i.ytimg.com/vi/${song.cover}/maxresdefault.jpg`;

/** Song outside the catalog: YouTube provides the title once the video starts. */
export const songFromVideo = (video: string): Song => ({
  id: '',
  title: 'Video de YouTube',
  artist: '',
  video,
  cover: video,
});
