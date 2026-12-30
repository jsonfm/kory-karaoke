import { Show } from 'solid-js';
import { verdictOf } from '../game/verdict';
import type { PhoneView } from '../shared/protocol';
import { formatPoints } from '../shared/text';

export default function MyResult(props: { tv: PhoneView }) {
  return (
    <Show when={props.tv.me}>
      {(me) => (
        <div class="my-result" style={{ '--color': me().color }}>
          <Show when={props.tv.state.revealed} fallback={<p><b>Mira la TV</b>Ya sale tu nota</p>}>
            <strong>{me().grade ?? '?'}<small>/100</small></strong>
            <p>
              <b>{verdictOf(me()).message}</b>
              {formatPoints(me().score)} puntos
            </p>
            <Show when={props.tv.award}>
              {(award) => (
                <p>
                  <b>{award().title}</b>
                  {award().detail}
                </p>
              )}
            </Show>
          </Show>
        </div>
      )}
    </Show>
  );
}
