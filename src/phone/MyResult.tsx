import { Show } from 'solid-js';
import { celebrates, verdictOf } from '../game/verdict';
import Face from '../shared/band/Face';
import { t } from '../shared/language';
import type { PhoneView } from '../shared/protocol';
import { formatPoints } from '../shared/text';

export default function MyResult(props: { tv: PhoneView }) {
  return (
    <Show when={props.tv.me}>
      {(me) => (
        <div class="my-result" style={{ '--color': me().color }}>
          <Show when={props.tv.state.revealed} fallback={<p><b>{t().phone.lookAtTv}</b>{t().phone.gradeSoon}</p>}>
            <Face color={me().color} singing={celebrates(verdictOf(me()).mood)} powered={verdictOf(me()).mood === 'star'} />
            <strong>{me().grade ?? '?'}<small>/100</small></strong>
            <p>
              <b>{verdictOf(me()).message}</b>
              {t().points(formatPoints(me().score))}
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
