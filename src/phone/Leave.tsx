import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import Face from '../shared/band/Face';
import Icon from '../shared/Icon';
import { t } from '../shared/language';
import { EndSession } from '../shared/settings';
import type { TvLink } from './tvLink';

function LeaveSheet(props: { link: TvLink; onClose(): void }) {
  const { tv, send, leave } = props.link;
  const [chosen, setChosen] = createSignal<number | null>(null);
  const others = () => tv.people.filter((person) => !person.isHost);
  const next = () => others().find(({ id }) => id === chosen());
  const handsOver = () => tv.isHost && others().length > 0;
  const detail = () => {
    if (!handsOver()) return t().leave.comeBack;
    return next() ? t().leave.nextMaster(next()!.name) : t().leave.nobodyChosen;
  };
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());
  // Closing gives the focus back, and removing it does not
  onCleanup(() => dialog.close());

  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="leave-title"
      onClose={props.onClose}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div class="sheet-body">
        <h2 id="leave-title">{handsOver() ? t().leave.whoStays : t().leave.question}</h2>
        <Show when={handsOver()}>
          <div class="chips" role="group" aria-labelledby="leave-title">
            <For each={others()}>
              {(person) => (
                <button aria-pressed={chosen() === person.id} onClick={() => setChosen(chosen() === person.id ? null : person.id)}>
                  <Face color={person.color} />
                  {person.name}
                </button>
              )}
            </For>
          </div>
        </Show>
        <p class="leave-detail" role="status">{detail()}</p>
        <button class="sheet-main" onClick={() => leave(next()?.id)}>{t().leave.leave}</button>
        <button class="sheet-second" onClick={() => dialog.close()}>{t().cancel}</button>
        <Show when={tv.isHost}>
          <EndSession onEnd={() => send({ type: 'end' })} />
        </Show>
      </div>
    </dialog>
  );
}

/** The way out of the room, for this phone or, from the one in control, for everyone. */
export default function Leave(props: { link: TvLink }) {
  const [asking, setAsking] = createSignal(false);
  return (
    <>
      <button onClick={() => setAsking(true)}>
        <Icon name="exit" />
        {t().leave.leave}
      </button>
      <Show when={asking()}>
        <LeaveSheet link={props.link} onClose={() => setAsking(false)} />
      </Show>
    </>
  );
}
