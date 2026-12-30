import { Show } from 'solid-js';
import { REACTIONS } from '../shared/protocol';
import type { TvLink } from './tvLink';

/** For whoever is not singing the current song. */
export default function Reactions(props: { link: TvLink }) {
  const { tv, performer, send } = props.link;
  return (
    <Show when={tv.state.song && !performer()}>
      <div class="reactions" role="group" aria-label="Enviar una reacción a la pantalla">
        {REACTIONS.map(({ emoji, label }, index) => (
          <button aria-label={label} onClick={() => send({ type: 'reaction', index })}>{emoji}</button>
        ))}
      </div>
    </Show>
  );
}
