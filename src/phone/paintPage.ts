import { createEffect } from 'solid-js';
import type { Song } from '../game/songs';
import { songColor } from '../shared/songColor';

/** Paints the whole page, past the edges when it bounces, and the browser's bar. */
export function paintPage(song: () => Song | null) {
  createEffect(() => {
    const color = songColor(song());
    document.documentElement.style.backgroundColor = color;
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = color;
  });
}
