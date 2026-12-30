import { Show } from 'solid-js';
import Icon from '../shared/Icon';
import Kory from './Kory';
import type { TvLink } from './tvLink';

const colorOf = (link: TvLink) => link.tv.me?.color ?? link.tv.color;

/** The way into the singing screen, where the microphone is turned off. Without a song, it only turns the microphone on and off. */
export default function MicrophoneButton(props: { link: TvLink; onSing(): void }) {
  const { tv, microphone } = props.link;
  const { open, opening, heard, error, toggle } = microphone;
  const inSong = () => tv.state.song && !tv.state.finished;
  const title = () => {
    if (opening()) return 'Encendiendo…';
    if (!open()) return 'Cantar';
    return inSong() ? 'Volver a cantar' : 'Micrófono listo';
  };
  const hint = () => {
    if (opening()) return 'Acepta el permiso si aparece';
    if (!open()) return 'Tu voz nunca sale del teléfono';
    return inSong() ? 'El micrófono sigue encendido' : 'Toca para apagarlo';
  };
  const press = () => {
    if (!open() || !inSong()) void toggle();
    if (inSong()) props.onSing();
  };
  return (
    <div class="mic" style={{ '--color': colorOf(props.link) }}>
      <button class="mic-panel" classList={{ on: open() }} onClick={press}>
        <Kory heard={heard} me={tv.me} asleep={!open()} />
        <span>
          <strong>{title()}</strong>
          <span>{hint()}</span>
        </span>
      </button>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
    </div>
  );
}

/** A switch for the microphone where only an icon fits. */
export function MicrophoneIcon(props: { link: TvLink }) {
  const { open, heard, toggle } = props.link.microphone;
  return (
    <button
      class="mic-icon"
      classList={{ on: open() }}
      style={{ '--color': colorOf(props.link), '--level': heard().level }}
      role="switch"
      aria-checked={open()}
      aria-label="Micrófono"
      onClick={toggle}
    >
      <Icon name={open() ? 'mic' : 'micOff'} />
    </button>
  );
}
