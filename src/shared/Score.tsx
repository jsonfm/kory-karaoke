import { createEffect, createSignal, onCleanup } from 'solid-js';
import { formatPoints } from './text';

const COUNT_MS = 700;

/** Score that counts up instead of jumping. */
export default function Score(props: { value: number }) {
  const [shown, setShown] = createSignal(0);
  let request = 0;
  createEffect(() => {
    const target = props.value;
    const from = shown();
    const began = performance.now();
    cancelAnimationFrame(request);
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - began) / COUNT_MS));
      setShown(Math.round(from + (target - from) * (1 - (1 - progress) ** 3)));
      if (progress < 1) request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
  });
  onCleanup(() => cancelAnimationFrame(request));
  return <>{formatPoints(shown())}</>;
}
