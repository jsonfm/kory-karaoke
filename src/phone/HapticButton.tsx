import { Show, type JSX } from 'solid-js';

const TAP_MS = 20;

/** A button that vibrates. Safari cannot vibrate, but an iPhone does it for its own switches, so there an invisible one takes the taps. */
export default function HapticButton(props: { label: string; expanded?: boolean; onTap(button: HTMLElement): void; children: JSX.Element }) {
  const canVibrate = 'vibrate' in navigator;
  let button!: HTMLButtonElement;
  const tap = () => {
    if (canVibrate) navigator.vibrate(TAP_MS);
    props.onTap(button);
  };
  return (
    <div class="haptic" onClick={tap}>
      <button ref={button} aria-label={props.label} aria-expanded={props.expanded}>{props.children}</button>
      <Show when={!canVibrate}>
        <input ref={(input) => input.setAttribute('switch', '')} type="checkbox" tabindex="-1" aria-hidden="true" />
      </Show>
    </div>
  );
}
