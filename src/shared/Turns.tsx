import { For, Show } from 'solid-js';
import Artwork from './Artwork';
import Icon from './Icon';
import { t } from './language';
import type { HostControls } from './protocol';
import { turnSingers } from './text';

/** The queue. Only the host can change it. */
export default function Turns(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <Show when={tv.state.turns.length > 0}>
      <section class="turns">
        <h2>{t().turns.title}</h2>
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
                    aria-label={t().turns.moveUp(turn.song.title)}
                    disabled={place() === 0}
                    onClick={() => send({ type: 'moveTurn', id: turn.id, to: place() - 1 })}
                  >
                    <Icon name="up" />
                  </button>
                  <button aria-label={t().turns.remove(turn.song.title)} onClick={() => send({ type: 'removeTurn', id: turn.id })}>
                    <Icon name="close" />
                  </button>
                </Show>
              </li>
            )}
          </For>
        </ol>
        <Show when={tv.isHost && (!tv.state.song || tv.state.finished)}>
          <button class="solid-button" onClick={() => send({ type: 'next' })}>{t().turns.startNext}</button>
        </Show>
      </section>
    </Show>
  );
}
