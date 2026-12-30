import { For, createSignal, onMount } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import { MAX_SINGERS, type Person } from '../shared/protocol';

/** After picking a song: who sings it, and whether it starts now or joins the queue. */
export default function TurnSheet(props: {
  song: Song;
  people: Person[];
  onAdd(singers: number[], now: boolean): void;
  onClose(): void;
}) {
  const [singers, setSingers] = createSignal<number[]>([]);
  const toggle = (id: number) =>
    setSingers((chosen) => (chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id].slice(-MAX_SINGERS)));
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());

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
        <h3>¿Quién canta?</h3>
        <div class="chips">
          <button aria-pressed={!singers().length} onClick={() => setSingers([])}>Quien quiera</button>
          <For each={props.people}>
            {(person) => (
              <button aria-pressed={singers().includes(person.id)} onClick={() => toggle(person.id)}>{person.name}</button>
            )}
          </For>
        </div>
        <button class="sheet-main" onClick={() => props.onAdd(singers(), true)}>Cantar ahora</button>
        <button class="sheet-second" onClick={() => props.onAdd(singers(), false)}>Agregar a los turnos</button>
      </div>
    </dialog>
  );
}
