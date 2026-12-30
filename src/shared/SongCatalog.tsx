import { For, Show, createEffect, createMemo, on, type JSX } from 'solid-js';
import type { SetStoreFunction } from 'solid-js/store';
import { GENRES, LANGUAGES, type Genre, type Language, type Song } from '../game/songs';
import Artwork from './Artwork';
import type { Library } from './createLibrary';
import Icon from './Icon';
import { filterSongs, isImported, NO_FILTER, type SongFilter } from './library';

const artistsOf = (songs: Song[]) => [...new Set(songs.map((song) => song.artist))];
const letterOf = (artist: string) => artist.normalize('NFD').toUpperCase().match(/^\p{L}/u)?.[0] ?? '#';

/** Songs with notes stand out with the bars that the big screen draws for them. */
function Scoring(props: { song: Song }) {
  return (
    <Show when={props.song.chart} fallback={props.song.lrclib_id && <span class="scoring">Ritmo</span>}>
      <span class="scoring pitch"><Icon name="notes" />Afinación</span>
    </Show>
  );
}

function FilterSelect(props: { label: string; all: string; value: string; onChange(value: string): void; children: JSX.Element }) {
  return (
    <select
      aria-label={props.label}
      classList={{ active: props.value !== '' }}
      value={props.value}
      onChange={(event) => props.onChange(event.currentTarget.value)}
    >
      <option value="">{props.all}</option>
      {props.children}
    </select>
  );
}

function Filters(props: { songs: Song[]; filter: SongFilter; setFilter: SetStoreFunction<SongFilter> }) {
  const artists = () => artistsOf(props.songs).filter(Boolean);
  return (
    <>
      <div class="search">
        <Icon name="search" />
        <input
          aria-label="Buscar canción o artista"
          placeholder="Canción o artista"
          value={props.filter.query}
          onInput={(event) => props.setFilter('query', event.currentTarget.value)}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          enterkeyhint="search"
          autocomplete="off"
        />
        <Show when={props.filter.query}>
          <button aria-label="Borrar búsqueda" onClick={() => props.setFilter('query', '')}>
            <Icon name="close" />
          </button>
        </Show>
      </div>
      <div class="filters" role="group" aria-label="Filtros">
        <button aria-pressed={props.filter.scored} onClick={() => props.setFilter('scored', !props.filter.scored)}>
          <Icon name="notes" />
          Con afinación
        </button>
        <Show when={props.songs.some(isImported)}>
          <button aria-pressed={props.filter.imported} onClick={() => props.setFilter('imported', !props.filter.imported)}>
            Mis letras
          </button>
        </Show>
        <FilterSelect
          label="Idioma"
          all="Todos los idiomas"
          value={props.filter.language}
          onChange={(value) => props.setFilter('language', value as Language | '')}
        >
          <For each={Object.entries(LANGUAGES)}>{([code, name]) => <option value={code}>{name}</option>}</For>
        </FilterSelect>
        <FilterSelect
          label="Género"
          all="Todos los géneros"
          value={props.filter.genre}
          onChange={(value) => props.setFilter('genre', value as Genre | '')}
        >
          <For each={Object.entries(GENRES)}>{([code, name]) => <option value={code}>{name}</option>}</For>
        </FilterSelect>
        <FilterSelect
          label="Artista"
          all="Todos los artistas"
          value={props.filter.artist}
          onChange={(value) => props.setFilter('artist', value)}
        >
          <For each={artists()}>{(artist) => <option value={artist}>{artist}</option>}</For>
        </FilterSelect>
      </div>
    </>
  );
}

function Letters(props: { songs: Song[]; onJump(letter: string): void }) {
  const letters = () => [...new Set(artistsOf(props.songs).map(letterOf))];
  return (
    <nav class="letters" aria-label="Ir a los artistas con la letra">
      <For each={letters()}>{(letter) => <button onClick={() => props.onJump(letter)}>{letter}</button>}</For>
    </nav>
  );
}

function Shelves(props: { songs: Song[]; onPick(song: Song): void }) {
  return (
    <div class="shelves">
      <For each={artistsOf(props.songs)}>
        {(artist) => (
          <section data-letter={letterOf(artist)}>
            <h2>{artist}</h2>
            <div class="shelf">
              <For each={props.songs.filter((song) => song.artist === artist)}>
                {(song) => (
                  <button class="card" onClick={() => props.onPick(song)}>
                    <Artwork song={song} large />
                    <span>{song.title}</span>
                    <Scoring song={song} />
                  </button>
                )}
              </For>
            </div>
          </section>
        )}
      </For>
    </div>
  );
}

function SearchResults(props: { songs: Song[]; onPick(song: Song): void; onAddLink(): void; onClear(): void }) {
  return (
    <>
      <p class="result-count" role="status">
        {props.songs.length === 1 ? '1 canción' : `${props.songs.length} canciones`}
      </p>
      <ul class="results">
        <For each={props.songs}>
          {(song) => (
            <li>
              <button onClick={() => props.onPick(song)}>
                <Artwork song={song} />
                <span>
                  <strong>{song.title}</strong>
                  <span>{song.artist}<Scoring song={song} /></span>
                </span>
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={!props.songs.length}>
        <p class="no-results">Ninguna canción coincide. Prueba con otra palabra o agrégala de YouTube.</p>
        <button class="add-link" onClick={props.onAddLink}>
          <Icon name="plus" />
          Agregar de YouTube
        </button>
      </Show>
      <button class="clear-filters" onClick={props.onClear}>Ver todas</button>
    </>
  );
}

/** Search, filters and every song. `children` go above the songs, and hide while searching. */
export default function SongCatalog(props: {
  library: Library;
  error: string | null;
  onPick(song: Song): void;
  onAddLink(): void;
  children?: JSX.Element;
}) {
  const { songs, filter, setFilter } = props.library;
  const filtering = () =>
    filter.query.trim() !== '' || filter.artist !== '' || filter.language !== '' || filter.genre !== '' || filter.scored || filter.imported;
  const results = createMemo(() => filterSongs(songs(), filter));
  let bar!: HTMLDivElement;
  let list!: HTMLDivElement;
  const showBelowBar = (element: HTMLElement) => {
    element.style.scrollMarginTop = `${bar.offsetHeight + 16}px`;
    element.scrollIntoView();
  };
  // The bar stays in view, so a search can start far down the list, where the new results would be out of sight
  createEffect(
    on(
      () => [filter.query, filter.artist, filter.language, filter.genre, filter.scored, filter.imported],
      () => list.getBoundingClientRect().top < bar.getBoundingClientRect().bottom && showBelowBar(list),
      { defer: true },
    ),
  );
  return (
    <>
      <div class="search-bar" ref={bar}>
        <Filters songs={songs()} filter={filter} setFilter={setFilter} />
        <Show when={!filtering()}>
          <Letters songs={songs()} onJump={(letter) => showBelowBar(list.querySelector<HTMLElement>(`[data-letter="${letter}"]`)!)} />
        </Show>
      </div>
      <Show when={props.error}>
        <p class="phone-error" role="alert">{props.error}</p>
      </Show>
      <div class="song-list" ref={list}>
        <Show
          when={filtering()}
          fallback={
            <>
              {props.children}
              <Shelves songs={songs()} onPick={props.onPick} />
            </>
          }
        >
          <SearchResults
            songs={results()}
            onPick={props.onPick}
            onAddLink={props.onAddLink}
            onClear={() => setFilter(NO_FILTER)}
          />
        </Show>
      </div>
    </>
  );
}
