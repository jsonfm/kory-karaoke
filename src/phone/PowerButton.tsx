import { Show } from 'solid-js';
import Icon from '../shared/Icon';
import type { Singer } from '../shared/protocol';
import Score from '../shared/Score';
import { RATING_LABELS } from '../shared/text';

/** What someone sees on their phone while singing. */
export default function PowerButton(props: { me: Singer; onUse(): void }) {
  const ready = () => props.me.energy >= 1;
  const use = () => {
    navigator.vibrate?.(60);
    props.onUse();
  };
  return (
    <div class="power" style={{ '--color': props.me.color, '--energy': props.me.powered ? 1 : props.me.energy }}>
      <p class="power-score">
        <strong><Score value={props.me.score} /></strong>
        <Show when={props.me.multiplier > 1}><span>x{props.me.multiplier}</span></Show>
      </p>
      <p class="power-rating">{props.me.rating && RATING_LABELS[props.me.rating]}</p>
      <button class="power-button" classList={{ ready: ready(), active: props.me.powered }} disabled={!ready()} onClick={use}>
        <span>
          <Icon name="bolt" />
          <strong>{props.me.powered ? '¡Puntos x2!' : ready() ? 'Usar poder' : `${Math.round(props.me.energy * 100)} %`}</strong>
        </span>
      </button>
      <p class="power-hint" role="status">
        {props.me.powered || ready() ? 'Duplica tus puntos 10 segundos' : 'Las notas doradas llenan tu poder'}
      </p>
    </div>
  );
}
