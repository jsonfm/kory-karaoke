import { t } from '../shared/language';

export type Language = 'es' | 'en' | 'it' | 'pt';

export type Genre = 'bachata' | 'ballad' | 'electronic' | 'pop' | 'regional_mexican' | 'rock' | 'sertanejo' | 'vallenato';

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
  /** Id of the synced lyrics on lrclib.net. They have no notes, so what scores is starting each line on time and fitting the song. */
  lrclib_id?: number;
  /** Which notes the song uses every few seconds, in no order, to score songs without a chart. See pitchHints.ts. */
  pitch_class_masks?: string;
  /** About how high the singing is every two seconds. */
  pitch_levels?: string;
  /** Milliseconds the singing in the video lags behind the lyrics. */
  shift?: number;
};

const VIDEO_LINK =
  /(?:^|\s)(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:(?:embed|shorts|live)\/|watch\/?\?(?:\S*&)?v=))([\w-]{11})(?![\w-])/i;

/** Only from links to YouTube. An id alone could be any word of 11 letters. */
export const parseVideoId = (input: string): string | null => input.match(VIDEO_LINK)?.[1] ?? null;

export const loadCatalog = (): Promise<Song[]> => fetch('songs/index.json').then((response) => response.json());

export const smallCover = (song: Song) => `https://i.ytimg.com/vi/${song.youtube_cover_id}/mqdefault.jpg`;
export const largeCover = (song: Song) => `https://i.ytimg.com/vi/${song.youtube_cover_id}/maxresdefault.jpg`;

/** Song outside the catalog. If YouTube does not give the title now, it does once the video starts. */
export async function songFromVideo(video: string): Promise<Song> {
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=https://youtu.be/${video}`).catch(() => null);
  if (response && [400, 401, 403, 404].includes(response.status)) {
    throw new Error(t().videoErrors[101]);
  }
  const { title, author_name } = response?.ok ? await response.json() : { title: t().youTubeLinks.untitled, author_name: '' };
  return { id: '', title, artist: author_name, youtube_video_id: video, youtube_cover_id: video };
}
