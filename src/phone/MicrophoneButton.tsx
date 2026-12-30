import { Show } from 'solid-js';
import Icon from '../shared/Icon';
import { MAX_SINGERS } from '../shared/protocol';
import type { TvLink } from './tvLink';
import VoiceWave from './VoiceWave';

const colorOf = (link: TvLink) => link.tv.me?.color ?? '#fff';

/** The switch says whether the microphone is on, and the wave shows what it hears. */
export default function MicrophoneButton(props: { link: TvLink }) {
  const { tv, microphone } = props.link;
  const { open, opening, heard, singing, dead, error, toggle } = microphone;
  const title = () => {
    if (opening()) return 'Encendiendo…';
    return open() ? 'Micrófono encendido' : 'Micrófono apagado';
  };
  const hint = () => {
    if (opening()) return 'Acepta el permiso si aparece';
    if (!open()) return 'Toca para cantar. Tu voz nunca sale del teléfono';
    if (dead()) return 'No llega sonido. Apágalo y enciéndelo otra vez';
    if (!tv.me && tv.state.singers.length >= MAX_SINGERS) return 'Ya cantan cuatro. Espera un turno';
    return singing() ? '¡Te escucho!' : 'Canta y verás tu voz aquí';
  };
  return (
    <div class="mic" style={{ '--color': colorOf(props.link) }}>
      <button
        class="mic-panel"
        classList={{ on: open(), opening: opening() }}
        role="switch"
        aria-checked={open()}
        aria-label="Micrófono"
        aria-describedby="mic-hint"
        onClick={toggle}
      >
        <Show when={open()}>
          <VoiceWave heard={heard} color={colorOf(props.link)} />
        </Show>
        <span class="mic-row">
          <span class="mic-dot">
            <Icon name={open() ? 'mic' : 'micOff'} />
          </span>
          <span class="mic-text">
            <strong>{title()}</strong>
            <span id="mic-hint">{hint()}</span>
          </span>
          <span class="mic-switch" />
        </span>
      </button>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
    </div>
  );
}

/** The same switch where only an icon fits. */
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
