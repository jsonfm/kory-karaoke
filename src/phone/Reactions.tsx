import { Show, createSignal } from 'solid-js';
import Icon from '../shared/Icon';
import { motion } from '../shared/motion';
import { REACTIONS } from '../shared/protocol';
import HapticButton from './HapticButton';
import type { TvLink } from './tvLink';

const canReact = ({ tv, performer }: TvLink) => tv.state.song && !performer();

/** The emoji jumps, and a copy flies away towards the TV. Several can fly at once. */
function launch(button: HTMLElement, emoji: string) {
  if (motion() === 'low') return;
  button.animate(
    [
      { transform: 'scale(0.7)' },
      { transform: 'scale(1.35) rotate(-12deg)', offset: 0.35 },
      { transform: 'scale(0.92) rotate(6deg)', offset: 0.65 },
      { transform: 'none' },
    ],
    { duration: 380, easing: 'ease-out' },
  );
  const copy = document.createElement('span');
  copy.className = 'reaction-copy';
  copy.textContent = emoji;
  button.after(copy);
  const drift = (Math.random() - 0.5) * 70;
  copy.animate(
    [
      { opacity: 1, transform: 'scale(0.8)' },
      { opacity: 1, transform: `translate(${drift * 0.7}px, -90px) scale(1.5) rotate(${drift / 3}deg)`, offset: 0.8 },
      { opacity: 0, transform: `translate(${drift}px, -170px) scale(1.1) rotate(${drift / 2}deg)` },
    ],
    { duration: 850, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
  ).onfinish = () => copy.remove();
}

/** For whoever is not singing the current song. */
export default function Reactions(props: { link: TvLink }) {
  return (
    <Show when={canReact(props.link)}>
      <div class="reactions" role="group" aria-label="Enviar una reacción a la pantalla">
        {REACTIONS.map(({ emoji, label }, index) => (
          <HapticButton
            label={label}
            onTap={(button) => {
              props.link.send({ type: 'reaction', index });
              launch(button, emoji);
            }}
          >
            {emoji}
          </HapticButton>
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
        <HapticButton label="Reacciones" expanded={open()} onTap={() => setOpen(!open())}>
          <Icon name={open() ? 'close' : 'smile'} />
        </HapticButton>
      </div>
    </Show>
  );
}
