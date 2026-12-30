import { Show, createSignal } from 'solid-js';
import Icon from '../shared/Icon';
import { REACTIONS } from '../shared/protocol';
import type { TvLink } from './tvLink';

const canReact = ({ tv, performer }: TvLink) => tv.state.song && !performer();

/** For whoever is not singing the current song. */
export default function Reactions(props: { link: TvLink }) {
  return (
    <Show when={canReact(props.link)}>
      <div class="reactions" role="group" aria-label="Enviar una reacción a la pantalla">
        {REACTIONS.map(({ emoji, label }, index) => (
          <button aria-label={label} onClick={() => props.link.send({ type: 'reaction', index })}>{emoji}</button>
        ))}
      </div>
    </Show>
  );
}

/** The reactions behind a floating button. They stay open, so sending several takes one tap each. */
export function ReactionMenu(props: { link: TvLink }) {
  const [open, setOpen] = createSignal(false);
  return (
    <Show when={canReact(props.link)}>
      <div class="reaction-menu">
        <Show when={open()}>
          <Reactions link={props.link} />
        </Show>
        <button aria-label="Reacciones" aria-expanded={open()} onClick={() => setOpen(!open())}>
          <Icon name={open() ? 'close' : 'smile'} />
        </button>
      </div>
    </Show>
  );
}
