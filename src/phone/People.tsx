import { For, Show, createSignal } from 'solid-js';
import Face from '../shared/band/Face';
import { NAME_LENGTH } from '../shared/ids';
import { t } from '../shared/language';
import { phoneName } from './identity';
import type { TvLink } from './tvLink';

/** Who is in the room, passing control, and this phone's name. */
export default function People(props: { link: TvLink; onHandOver?(): void }) {
  const { tv, send } = props.link;
  const [chosen, setChosen] = createSignal<number | null>(null);

  const handOver = (to: number) => {
    send({ type: 'handOver', to });
    setChosen(null);
    props.onHandOver?.();
  };

  let nameInput!: HTMLInputElement;
  const rename = (event: SubmitEvent) => {
    event.preventDefault();
    props.link.rename(nameInput.value);
    nameInput.value = phoneName();
    nameInput.blur();
  };

  return (
    <section class="people">
      <h2>{t().inTheRoom}</h2>
      <Show when={tv.isHost && tv.people.length > 1}>
        <p>{t().people.handOverHelp}</p>
      </Show>
      <ul>
        <For each={tv.people}>
          {(person) => (
            <li>
              <Show when={tv.isHost && !person.isHost} fallback={<div class="with-face"><Face color={person.color} />{person.name}</div>}>
                <button
                  class="person with-face"
                  aria-expanded={chosen() === person.id}
                  onClick={() => setChosen(chosen() === person.id ? null : person.id)}
                >
                  <Face color={person.color} />
                  {person.name}
                </button>
                <Show when={chosen() === person.id}>
                  <button class="hand-over" aria-label={t().people.handOverTo(person.name)} onClick={() => handOver(person.id)}>{t().people.handOver}</button>
                </Show>
              </Show>
              <Show when={person.isHost}>
                <span class="master">{t().people.master}</span>
              </Show>
            </li>
          )}
        </For>
      </ul>
      <form onSubmit={rename}>
        <label for="phone-name">{t().join.yourName}</label>
        <div class="link-row">
          <input id="phone-name" ref={nameInput} value={phoneName()} maxlength={NAME_LENGTH} autocomplete="given-name" />
          <button type="submit">{t().save}</button>
        </div>
      </form>
    </section>
  );
}
