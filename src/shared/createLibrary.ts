import { createMemo, createResource, createSignal } from 'solid-js';
import { createStore } from 'solid-js/store';
import { loadCatalog } from '../game/songs';
import { clearImported, importCharts, isImported, NO_FILTER, withImported } from './library';

/** The songs this device can pick, and how they are filtered. */
export function createLibrary() {
  const [published] = createResource(loadCatalog, { initialValue: [] });
  const [imports, setImports] = createSignal(0);
  const songs = createMemo(() => {
    imports();
    return withImported(published());
  });
  const [filter, setFilter] = createStore({ ...NO_FILTER });

  return {
    songs,
    filter,
    setFilter,
    importedCount: () => songs().filter(isImported).length,
    async importFiles(files: File[]) {
      const result = await importCharts(files, published());
      setImports(imports() + 1);
      return result;
    },
    clearImported() {
      clearImported();
      setImports(imports() + 1);
      // The filter could point at songs or artists that no longer exist
      setFilter(NO_FILTER);
    },
  };
}
export type Library = ReturnType<typeof createLibrary>;
