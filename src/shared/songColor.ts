import type { Song } from '../game/songs';

/** Dark enough for white text, and apart from every singer's color, so the band stands out on all of them. */
const COLORS = ['#55259c', '#0f5f38', '#07586b', '#1d3b9c', '#8c1c45'];

/** Not taken from the cover: most covers are warm, and more than half of the catalog came out the same red. */
export function songColor(song: Song | null): string {
  if (!song) return COLORS[0];
  let hash = 0;
  for (const letter of song.youtube_video_id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}
