import { For, Show, createEffect, createMemo, createSelector, createSignal, on, onCleanup, onMount, type JSX } from 'solid-js';
import type { Genre, Language, Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import { CALM } from '../shared/band/acting';
import Band from '../shared/band/Band';
import { BAND, KORY, type Character } from '../shared/band/characters';
import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { t } from '../shared/language';
import { filterSongs, isImported, NO_FILTER } from '../shared/library';
import Scoring from '../shared/Scoring';

const SINGERS: Record<Genre, Character['id']> = {
  bachata: 'gala',
  ballad: 'balada',
  electronic: 'cabaret',
  pop: 'pop',
  regional_mexican: 'tropical',
  rock: 'rockera',
  sertanejo: 'urbano',
  vallenato: 'disco',
};
const singerOf = (song?: Song) => BAND.find(({ id }) => song?.genre && id === SINGERS[song.genre]) ?? KORY;
const letterOf = ({ artist }: Song) => artist.normalize('NFD').toUpperCase().match(/^\p{L}/u)?.[0] ?? '#';

/** Letters that fit in two lines at full size. */
const LONG_TITLE = 28;

/** Kept while the catalog is closed, so it opens where it was. */
const [selectedId, setSelectedId] = createSignal('');

/** The songs that pass the filter, and the one in front. */
export function createSelection(library: Library) {
  const songs = createMemo(() => filterSongs(library.songs(), library.filter));
  const selected = createMemo<Song | undefined>(() => songs().find(({ id }) => id === selectedId()) ?? songs()[0]);
  return { songs, selected, select: (song: Song) => setSelectedId(song.id) };
}
type Selection = ReturnType<typeof createSelection>;

/** Buttons in a line where moving is already choosing. Only the chosen one can be reached from outside. */
function Choices<T extends string>(props: { class: string; label: string; items: T[]; chosen: T; onChoose(item: T): void; children(item: T): JSX.Element }) {
  return (
    <div class={props.class} role="group" aria-label={props.label} data-row>
      <For each={props.items}>
        {(item) => (
          <button
            tabindex={item === props.chosen ? 0 : -1}
            aria-pressed={item === props.chosen}
            onFocus={(event) => {
              event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              props.onChoose(item);
            }}
            // Safari does not focus the buttons it clicks
            onClick={(event) => event.currentTarget.focus()}
          >
            {props.children(item)}
          </button>
        )}
      </For>
    </div>
  );
}

function Toggle(props: { on: boolean; onClick(): void; children: JSX.Element }) {
  return <button class="toggle" aria-pressed={props.on} onClick={props.onClick}>{props.children}</button>;
}

/** What is typed or toggled. Each press on the language moves to the next one. */
export function Filters(props: { library: Library }) {
  const { songs, filter, setFilter } = props.library;
  const languages = () => ['', ...Object.keys(t().songLanguages)] as (Language | '')[];
  const nextLanguage = () => languages()[(languages().indexOf(filter.language) + 1) % languages().length];
  return (
    <>
      <div class="search">
        <Icon name="search" />
        <input
          aria-label={t().catalog.search}
          placeholder={t().catalog.searchHint}
          value={filter.query}
          onInput={(event) => setFilter('query', event.currentTarget.value)}
          onKeyDown={(event) => event.key === 'Enter' && document.querySelector<HTMLElement>('.rail [tabindex="0"]')?.focus()}
          enterkeyhint="search"
          autocomplete="off"
        />
        <Show when={filter.query}>
          <button aria-label={t().catalog.clearSearch} onClick={() => setFilter('query', '')}>
            <Icon name="close" />
          </button>
        </Show>
      </div>
      <Toggle on={filter.scored} onClick={() => setFilter('scored', !filter.scored)}>
        <Icon name="notes" />
        {t().catalog.withPitch}
      </Toggle>
      <Toggle on={filter.language !== ''} onClick={() => setFilter('language', nextLanguage())}>
        {filter.language ? t().songLanguages[filter.language] : t().catalog.allLanguages}
      </Toggle>
      <Show when={songs().some(isImported)}>
        <Toggle on={filter.imported} onClick={() => setFilter('imported', !filter.imported)}>{t().catalog.myLyrics}</Toggle>
      </Show>
    </>
  );
}

/** The covers slide under the focus, which stays in its place. */
function Rail(props: { selection: Selection; onPick(song: Song): void }) {
  const { songs, selected, select } = props.selection;
  const isSelected = createSelector(selected);
  let rail!: HTMLDivElement;
  const slide = (behavior: ScrollBehavior) => {
    const tile = rail.querySelector<HTMLElement>('.selected');
    const first = rail.firstElementChild as HTMLElement | null;
    if (!tile || !first) return;
    const left = tile.offsetLeft - first.offsetLeft;
    // Sliding over many covers would take long and load all of them
    const near = Math.abs(left - rail.scrollLeft) < rail.clientWidth;
    rail.scrollTo({ left, behavior: near ? behavior : 'auto' });
  };
  onMount(() => {
    slide('auto');
    rail.querySelector<HTMLElement>('.selected')?.focus({ preventScroll: true });
    const onResize = () => slide('auto');
    window.addEventListener('resize', onResize);
    onCleanup(() => window.removeEventListener('resize', onResize));
  });
  createEffect(on(selected, () => slide('smooth'), { defer: true }));
  return (
    <div class="rail" ref={rail} role="group" aria-label={t().songs} data-row>
      <For each={songs()}>
        {(song) => (
          <button
            classList={{ selected: isSelected(song) }}
            tabindex={isSelected(song) ? 0 : -1}
            aria-label={`${song.title}, ${song.artist}`}
            onFocus={() => select(song)}
            // The first click only brings a song to the front, so it must not get the focus before the click
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => (isSelected(song) ? props.onPick(song) : event.currentTarget.focus({ preventScroll: true }))}
          >
            <Artwork song={song} large />
          </button>
        )}
      </For>
    </div>
  );
}

/** Picks a song as in a console: genres, covers, and the one in front with its singer. */
export default function SongSelect(props: { library: Library; selection: Selection; error: string | null; onPick(song: Song): void; onAddLink(): void }) {
  const { filter, setFilter } = props.library;
  const { songs, selected, select } = props.selection;
  const genres = () => ['', ...Object.keys(t().genres)] as (Genre | '')[];
  const letters = createMemo(() => [...new Set(songs().map(letterOf))]);
  const jump = (letter: string) => {
    const song = selected();
    if (!song || letterOf(song) !== letter) select(songs().find((other) => letterOf(other) === letter)!);
  };
  return (
    <>
      <div class="select-singer">
        <Band
          framing={{ columns: 1, rows: 1, width: 3.4, height: 4.5, bottom: 0, floor: 0.08 }}
          actors={[singerOf(selected())].map((character) => ({
            key: character.id,
            character,
            live: () => ({ ...CALM, pose: selected() ? undefined : 'dizzy' }),
          }))}
        />
      </div>
      <Choices class="genres" label={t().catalog.genre} items={genres()} chosen={filter.genre} onChoose={(genre) => setFilter('genre', genre)}>
        {(genre) => (genre ? t().genres[genre] : t().catalog.all)}
      </Choices>
      <Show
        when={selected()}
        fallback={
          <div class="select-song">
            <p class="select-empty" role="status">{t().catalog.noResults}</p>
            <div class="select-actions">
              <button class="select-main" onClick={props.onAddLink}>{t().addFromYouTube}</button>
              <button class="toggle" onClick={() => setFilter(NO_FILTER)}>{t().catalog.showAll}</button>
            </div>
          </div>
        }
      >
        <div class="select-rail">
          <Rail selection={props.selection} onPick={props.onPick} />
          <Choices class="letters" label={t().catalog.letters} items={letters()} chosen={letterOf(selected()!)} onChoose={jump}>
            {(letter) => letter}
          </Choices>
        </div>
        <Show when={selected()} keyed>
          {(song) => (
            <div class="select-song">
              <p class="select-artist">{song.artist}</p>
              <h1 classList={{ long: song.title.length > LONG_TITLE }}>{song.title}</h1>
              <p class="select-facts">
                <Show when={song.genre}>{(genre) => <span>{t().genres[genre()]}</span>}</Show>
                <Show when={song.language}>{(language) => <span>{t().songLanguages[language()]}</span>}</Show>
                <Scoring song={song} />
              </p>
              <div class="select-actions">
                <button class="select-main" onClick={() => props.onPick(song)}>
                  <Icon name="mic" />
                  {t().microphone.sing}
                </button>
              </div>
              <Show when={props.error}>
                <p class="phone-error" role="alert">{props.error}</p>
              </Show>
            </div>
          )}
        </Show>
      </Show>
    </>
  );
}
