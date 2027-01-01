import { Show, type JSX } from 'solid-js';

const TAP_MS = 20;

/** A button that vibrates. Safari cannot vibrate, but an iPhone does it for its own switches, so there an invisible one takes the taps. Its label covers the button instead of the switch itself, which would block scrolling. */
export default function HapticButton(props: { class?: string; label?: string; expanded?: boolean; onTap(button: HTMLElement): void; children: JSX.Element }) {
  const canVibrate = 'vibrate' in navigator;
  let button!: HTMLButtonElement;
  const tap = () => {
    if (canVibrate) navigator.vibrate(TAP_MS);
    props.onTap(button);
  };
  return (
    <div class="haptic">
      <button ref={button} class={props.class} aria-label={props.label} aria-expanded={props.expanded} onClick={tap}>{props.children}</button>
      <Show when={!canVibrate}>
        <label aria-hidden="true">
          <input ref={(input) => input.setAttribute('switch', '')} type="checkbox" tabindex="-1" onClick={tap} />
        </label>
      </Show>
    </div>
  );
}
