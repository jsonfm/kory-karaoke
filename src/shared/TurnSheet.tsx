import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from './Artwork';
import { MAX_SINGERS, type Person } from './protocol';
import { joinNames } from './text';

/** After picking a song: whether it starts now or joins the queue. Anyone can sing it, unless it is reserved for some people. */
export default function TurnSheet(props: {
  song: Song;
  people: Person[];
  onAdd(singers: number[], now: boolean): void;
  onClose(): void;
}) {
  const [singers, setSingers] = createSignal<number[]>([]);
  const toggle = (id: number) =>
    setSingers((chosen) => (chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id].slice(-MAX_SINGERS)));
  /** Without those who left, so the song is never reserved for someone the sheet no longer shows. */
  const reserved = () => props.people.filter(({ id }) => singers().includes(id));
  const add = (now: boolean) => props.onAdd(reserved().map(({ id }) => id), now);
  const scored = () => Boolean(props.song.chart || props.song.lrclib_id);
  const whoSings = () => {
    const names = reserved().map(({ name }) => name);
    if (names.length) return `Solo ${names.length > 1 ? 'cantan' : 'canta'} ${joinNames(names)}`;
    if (!scored()) return 'Este video no da puntos';
    return props.people.length ? 'Canta cualquiera que abra su micrófono' : 'Escanea el QR para cantar con puntos';
  };
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());
  // Closing gives the focus back, and removing it does not
  onCleanup(() => dialog.close());

  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="turn-song"
      onClose={props.onClose}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div class="sheet-body">
        <div class="sheet-song">
          <Artwork song={props.song} />
          <div>
            <h2 id="turn-song">{props.song.title}</h2>
            <p>{props.song.artist}</p>
          </div>
        </div>
        <p class="sheet-who" role="status">{whoSings()}</p>
        <Show when={props.people.length}>
          <h3 id="turn-reserve">Reservar para</h3>
          <div class="chips" role="group" aria-labelledby="turn-reserve">
            <For each={props.people}>
              {(person) => (
                <button
                  class="tinted"
                  style={{ '--color': person.color }}
                  aria-pressed={singers().includes(person.id)}
                  onClick={() => toggle(person.id)}
                >
                  {person.name}
                </button>
              )}
            </For>
          </div>
        </Show>
        <button class="sheet-main" onClick={() => add(true)}>Cantar ahora</button>
        <button class="sheet-second" onClick={() => add(false)}>Agregar a los turnos</button>
      </div>
    </dialog>
  );
}
