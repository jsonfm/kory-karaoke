import { For, Show, createEffect, createMemo, createSignal, onCleanup } from 'solid-js';
import { motion } from '../motion';
import { pictureOf } from './pictures';
import type { Actor, Framing, Show as Performance } from './stage';

/** three.js needs WebGL 2, which the browsers of old TVs and iPhones lack. */
const canDraw = () => {
  const context = document.createElement('canvas').getContext('webgl2');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
};
const [failed, setFailed] = createSignal(!canDraw());

/** Singers in 3D, each one in its place from left to right. Where that is not possible, their pictures. */
export default function Band(props: { class?: string; actors: Actor[]; framing: Framing; rings?: Performance['rings'] }) {
  let host!: HTMLDivElement;
  const pictures = createMemo(() => failed() || motion() === 'pictures');
  createEffect(() => {
    if (pictures()) return;
    let stop: (() => void) | undefined;
    let closed = false;
    onCleanup(() => {
      closed = true;
      stop?.();
    });
    const onFail = () => setFailed(true);
    import('./stage').then(({ perform }) => {
      if (!closed) stop = perform(host, { actors: () => props.actors, framing: () => props.framing, rings: props.rings, onFail });
    }).catch(onFail);
  });
  return (
    <div ref={host} class={`band ${props.class ?? ''}`} aria-hidden="true">
      <Show when={pictures()}>
        <div class="band-pictures" style={{ '--columns': props.framing.rows > 1 ? props.framing.columns : props.actors.length, '--rows': props.framing.rows, '--floor': props.framing.floor }}>
          <For each={props.actors}>{(actor) => <img src={pictureOf(actor.character)} alt="" />}</For>
        </div>
      </Show>
    </div>
  );
}
