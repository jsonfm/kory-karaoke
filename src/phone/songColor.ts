import { createEffect } from 'solid-js';
import type { Song } from '../game/songs';

/** Dark enough for white text, and apart from every singer's color, so Kory stands out on all of them. */
const COLORS = ['#8c1c45', '#0f5f38', '#07586b', '#1d3b9c', '#55259c'];

/** Not taken from the cover: most covers are warm, and more than half of the catalog came out the same red. */
export function songColor(song: Song | null): string {
  if (!song) return COLORS[0];
  let hash = 0;
  for (const letter of song.youtube_video_id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

/** Paints the whole page, past the edges when it bounces, and the browser's bar. */
export function paintPage(song: () => Song | null) {
  createEffect(() => {
    const color = songColor(song());
    document.documentElement.style.backgroundColor = color;
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = color;
  });
}
