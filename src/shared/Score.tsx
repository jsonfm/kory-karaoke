import { createEffect, createSignal, on, onCleanup } from 'solid-js';
import { formatPoints } from './text';

/** A slow TV cannot afford to draw the number again on every frame. */
const STEP_MS = 100;
/** Part of what is missing that each step adds. */
const STEP_SHARE = 0.4;

/** Score that counts up instead of jumping. It keeps counting when the value changes on the way. */
export default function Score(props: { value: number }) {
  const [shown, setShown] = createSignal(0);
  let timer: number | undefined;
  const step = () => {
    const missing = props.value - shown();
    setShown(shown() + Math.sign(missing) * Math.ceil(Math.abs(missing) * STEP_SHARE));
    if (shown() !== props.value) return;
    clearInterval(timer);
    timer = undefined;
  };
  createEffect(on(() => props.value, () => (timer ??= window.setInterval(step, STEP_MS))));
  onCleanup(() => clearInterval(timer));
  return <>{formatPoints(shown())}</>;
}
