import { For, Show, createMemo, createSignal } from 'solid-js';
import type { SetStoreFunction } from 'solid-js/store';
import { parseVideoId, songFromVideo, type Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import Icon from '../shared/Icon';
import { filterSongs, isImported, type SongFilter } from './library';
import MicrophoneButton from './MicrophoneButton';
import Turns from './Turns';
import type { TvLink } from './tvLink';

export const NO_FILTER: SongFilter = { query: '', artist: '', scored: false, imported: false };

const artistsOf = (songs: Song[]) => [...new Set(songs.map((song) => song.artist))];

const scoringLabel = (song: Song) => {
  if (song.chart) return 'Con puntaje';
  return song.lrclib_id ? 'Con letra' : null;
};

function Filters(props: { songs: Song[]; filter: SongFilter; setFilter: SetStoreFunction<SongFilter> }) {
  const artists = () => artistsOf(props.songs).filter(Boolean).sort((a, b) => a.localeCompare(b));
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
        <button aria-pressed={props.filter.scored} onClick={() => props.setFilter('scored', !props.filter.scored)}>Con puntaje</button>
        <Show when={props.songs.some(isImported)}>
          <button aria-pressed={props.filter.imported} onClick={() => props.setFilter('imported', !props.filter.imported)}>
            Mis letras
          </button>
        </Show>
        <select
          aria-label="Artista"
          classList={{ active: props.filter.artist !== '' }}
          value={props.filter.artist}
          onChange={(event) => props.setFilter('artist', event.currentTarget.value)}
        >
          <option value="">Todos los artistas</option>
          <For each={artists()}>{(artist) => <option value={artist}>{artist}</option>}</For>
        </select>
      </div>
    </>
  );
}

function Shelves(props: { songs: Song[]; onPick(song: Song): void }) {
  return (
    <For each={artistsOf(props.songs)}>
      {(artist) => (
        <section>
          <h2>{artist}</h2>
          <div class="shelf">
            <For each={props.songs.filter((song) => song.artist === artist)}>
              {(song) => (
                <button class="card" onClick={() => props.onPick(song)}>
                  <Artwork song={song} large />
                  <span>{song.title}</span>
                  <Show when={scoringLabel(song)}>
                    <span class="card-sing">{scoringLabel(song)}</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
        </section>
      )}
    </For>
  );
}

function SearchResults(props: { songs: Song[]; onPick(song: Song): void; onClear(): void }) {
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
                  <span>{[song.artist, scoringLabel(song)].filter((part) => part !== null).join(' · ')}</span>
                </span>
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={!props.songs.length}>
        <p class="no-results">Ninguna canción coincide. Prueba con otra palabra o pega un enlace de YouTube.</p>
      </Show>
      <button class="clear-filters" onClick={props.onClear}>Ver todas</button>
    </>
  );
}

function YouTubeLinkForm(props: { onPick(song: Song): void }) {
  const [link, setLink] = createSignal('');
  const [invalid, setInvalid] = createSignal(false);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const video = parseVideoId(link());
    setInvalid(!video);
    if (!video) return;
    setLink('');
    props.onPick(songFromVideo(video));
  };
  return (
    <form onSubmit={submit}>
      <label for="video-link">¿Buscas otra?</label>
      <div class="link-row">
        <input
          id="video-link"
          placeholder="Pega un enlace de YouTube"
          value={link()}
          onInput={(event) => setLink(event.currentTarget.value)}
          autocomplete="off"
        />
        <button type="submit">Elegir</button>
      </div>
      <Show when={invalid()}>
        <p class="phone-error" role="alert">Ese enlace no parece de un video de YouTube.</p>
      </Show>
    </form>
  );
}

/** The host's home screen. The filter lives outside, so it survives opening the player. */
export default function SongBrowser(props: {
  link: TvLink;
  songs: Song[];
  filter: SongFilter;
  setFilter: SetStoreFunction<SongFilter>;
  error: string | null;
  onPick(song: Song): void;
  onOpenSettings(): void;
}) {
  const filtering = () =>
    props.filter.query.trim() !== '' || props.filter.artist !== '' || props.filter.scored || props.filter.imported;
  const results = createMemo(() => filterSongs(props.songs, props.filter));
  return (
    <div class="library" classList={{ 'with-mini': props.link.tv.state.song !== null }}>
      <header class="library-header">
        <h1>Canciones</h1>
        <button onClick={props.onOpenSettings}>
          <Icon name="settings" />
          Ajustes
        </button>
      </header>
      <p class="role">Tú controlas el karaoke</p>

      <Filters songs={props.songs} filter={props.filter} setFilter={props.setFilter} />
      <Show when={props.error}>
        <p class="phone-error" role="alert">{props.error}</p>
      </Show>
      <Show
        when={filtering()}
        fallback={
          <>
            <MicrophoneButton link={props.link} />
            <Turns link={props.link} />
            <Shelves songs={props.songs} onPick={props.onPick} />
          </>
        }
      >
        <SearchResults songs={results()} onPick={props.onPick} onClear={() => props.setFilter(NO_FILTER)} />
      </Show>
      <YouTubeLinkForm onPick={props.onPick} />
    </div>
  );
}
