import { Show } from 'solid-js';
import type { PhoneView } from '../shared/protocol';
import Score from '../shared/Score';

export default function MyResult(props: { tv: PhoneView }) {
  return (
    <Show when={props.tv.me}>
      {(me) => (
        <div class="my-result" style={{ '--color': me().color }}>
          <strong><Score value={me().score} /></strong>
          <Show when={props.tv.award}>
            {(award) => (
              <p>
                <b>{award().title}</b>
                {award().detail}
              </p>
            )}
          </Show>
        </div>
      )}
    </Show>
  );
}
