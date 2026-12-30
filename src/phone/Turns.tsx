import { For, Show } from 'solid-js';
import Artwork from '../shared/Artwork';
import Icon from '../shared/Icon';
import { turnSingers } from '../shared/text';
import type { TvLink } from './tvLink';

/** The queue. Only the host can change it. */
export default function Turns(props: { link: TvLink }) {
  const { tv, send } = props.link;
  return (
    <Show when={tv.state.turns.length > 0}>
      <section class="turns">
        <h2>Turnos</h2>
        <ol>
          <For each={tv.state.turns}>
            {(turn, place) => (
              <li>
                <Artwork song={turn.song} />
                <div>
                  <strong>{turn.song.title}</strong>
                  <span>{turnSingers(turn.singers)}</span>
                </div>
                <Show when={tv.isHost}>
                  <button
                    aria-label={`Adelantar ${turn.song.title}`}
                    disabled={place() === 0}
                    onClick={() => send({ type: 'moveTurn', id: turn.id, to: place() - 1 })}
                  >
                    <Icon name="up" />
                  </button>
                  <button aria-label={`Quitar ${turn.song.title}`} onClick={() => send({ type: 'removeTurn', id: turn.id })}>
                    <Icon name="close" />
                  </button>
                </Show>
              </li>
            )}
          </For>
        </ol>
        <Show when={tv.isHost && (!tv.state.song || tv.state.finished)}>
          <button class="solid-button" onClick={() => send({ type: 'next' })}>Empezar el siguiente</button>
        </Show>
      </section>
    </Show>
  );
}
