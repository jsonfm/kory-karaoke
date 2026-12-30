import { Show } from 'solid-js';
import { REACTIONS } from '../shared/protocol';
import { joinNames } from '../shared/text';
import MicrophoneButton from './MicrophoneButton';
import type { TvLink } from './tvLink';

/** The microphone for whoever can sing this song, and reactions for whoever is not singing. */
export default function SingOrCheer(props: { link: TvLink; onSing(): void }) {
  const { tv, performer, send } = props.link;
  return (
    <>
      <Show
        when={tv.canSing}
        fallback={<p class="phone-note">Ahora {tv.state.invited.length > 1 ? 'cantan' : 'canta'} {joinNames(tv.state.invited)}</p>}
      >
        <MicrophoneButton link={props.link} onSing={props.onSing} />
      </Show>
      <Show when={tv.state.song && !performer()}>
        <div class="reactions" role="group" aria-label="Enviar una reacción a la pantalla">
          {REACTIONS.map(({ emoji, label }, index) => (
            <button aria-label={label} onClick={() => send({ type: 'reaction', index })}>{emoji}</button>
          ))}
        </div>
      </Show>
    </>
  );
}
