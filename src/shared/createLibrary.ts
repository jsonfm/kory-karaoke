import { createMemo, createResource, createSignal } from 'solid-js';
import { createStore } from 'solid-js/store';
import { loadCatalog, type Song } from '../game/songs';
import { clearImported, importCharts, isImported, mergeSongs, NO_FILTER, savedSongs, saveSongs, sortSongs, withImported } from './library';
import type { ImportedSong } from './protocol';

/** The songs this device can pick, and how they are filtered. `shared` are the imported songs of the TV, when this is a phone. */
export function createLibrary(shared: () => Song[] | null = () => null) {
  const [published] = createResource(loadCatalog, { initialValue: [] });
  const [own, setOwn] = createSignal(savedSongs());
  const songs = createMemo(() => sortSongs(withImported(published(), shared() ?? own().map(({ song }) => song))));
  const [filter, setFilter] = createStore({ ...NO_FILTER });

  return {
    songs,
    /** The imported songs saved on this device. */
    own,
    filter,
    setFilter,
    importedCount: () => songs().filter(isImported).length,
    async importFiles(files: File[]) {
      const result = await importCharts(files, published());
      setOwn(savedSongs());
      return result;
    },
    add(added: ImportedSong[]) {
      setOwn(mergeSongs(own(), added));
      try {
        saveSongs(own());
      } catch {
        // They last until the page closes, and the host's phone sends its copy again
      }
    },
    clearImported() {
      clearImported();
      setOwn([]);
      // The filter could point at songs or artists that no longer exist
      setFilter(NO_FILTER);
    },
  };
}
export type Library = ReturnType<typeof createLibrary>;
