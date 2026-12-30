import { createEffect, createMemo, on } from 'solid-js';
import { createLibrary, type Library } from '../shared/createLibrary';
import type { ImportedSong } from '../shared/protocol';
import type { TvLink } from './tvLink';

/** The TV drops a phone that is silent for too long, and all the songs in one message could take longer than that. */
const SONGS_PER_MESSAGE = 10;

/** The host's songs. The TV holds the imported ones, so they outlast this phone. The phone keeps a copy, in case the TV loses them. */
export function createSharedLibrary({ tv, songs, send }: TvLink): Library {
  const library = createLibrary(songs);
  const share = (added: ImportedSong[]) => {
    for (let i = 0; i < added.length; i += SONGS_PER_MESSAGE) send({ type: 'addSongs', songs: added.slice(i, i + SONGS_PER_MESSAGE) });
  };

  const hosting = createMemo(() => tv.isHost && songs() !== null);
  createEffect(
    on(hosting, () => {
      if (!hosting()) return;
      const held = new Set(songs()!.map(({ id }) => id));
      share(library.own().filter(({ song }) => !held.has(song.id)));
    }),
  );
  // Cleared on the TV: the copy would bring them back
  createEffect(on(songs, (now, before) => tv.isHost && before?.length && now?.length === 0 && library.clearImported()));

  return {
    ...library,
    async importFiles(files) {
      const result = await library.importFiles(files);
      share(result.added);
      return result;
    },
    clearImported() {
      library.clearImported();
      send({ type: 'clearSongs' });
    },
  };
}
