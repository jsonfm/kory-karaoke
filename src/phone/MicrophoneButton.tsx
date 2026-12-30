import { Show } from 'solid-js';
import Icon from '../shared/Icon';
import { MAX_SINGERS } from '../shared/protocol';
import { RATING_LABELS, formatPoints } from '../shared/text';
import type { TvLink } from './tvLink';

export default function MicrophoneButton(props: { link: TvLink }) {
  const { tv, microphone } = props.link;
  const hint = () =>
    microphone.open() && tv.state.singers.length >= MAX_SINGERS
      ? 'Ya cantan cuatro. Espera un turno.'
      : 'Solo se envía la nota, nunca tu voz';
  return (
    <div class="mic" style={{ '--color': tv.me?.color ?? '#fff', '--level': microphone.level() }}>
      <button class="mic-button" aria-pressed={microphone.open()} onClick={microphone.toggle}>
        <span class="mic-dot">
          <Icon name="mic" />
        </span>
        <span class="mic-text">
          <strong>{microphone.open() ? 'Micrófono abierto' : 'Cantar con este teléfono'}</strong>
          <Show when={microphone.open() && tv.me} fallback={<span>{hint()}</span>}>
            {(me) => (
              <span>
                {formatPoints(me().score)} puntos{me().multiplier > 1 ? `, combo x${me().multiplier}` : ''}
                <Show when={me().rating}>{(rating) => <>. {RATING_LABELS[rating()]}</>}</Show>
              </span>
            )}
          </Show>
        </span>
      </button>
      <Show when={microphone.error()}>
        <p class="phone-error" role="alert">{microphone.error()}</p>
      </Show>
    </div>
  );
}
