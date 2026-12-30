import { createEffect, onCleanup, onMount } from 'solid-js';
import type { Heard } from './microphone';

const BAR = 3;
const STEP = 5;
/** Matches the microphone's frame rate, so the bars glide instead of jumping. */
const STEP_MS = 40;
const NO_NOTE = 'rgba(255, 255, 255, 0.4)';

/** The voice, born in the center and moving outwards. Bars take the singer's color when they are a note. */
export default function VoiceWave(props: { heard: () => Heard; color: string }) {
  let canvas!: HTMLCanvasElement;
  let history: Heard[] = [];
  let heardAt = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  createEffect(() => {
    history = [props.heard(), ...history.slice(0, 120)];
    heardAt = performance.now();
  });

  onMount(() => {
    const context = canvas.getContext('2d')!;
    const { clientWidth: width, clientHeight: height } = canvas;
    canvas.width = width * devicePixelRatio;
    canvas.height = height * devicePixelRatio;
    context.scale(devicePixelRatio, devicePixelRatio);
    context.lineWidth = BAR;
    context.lineCap = 'round';

    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      context.clearRect(0, 0, width, height);
      const glide = still ? 0 : Math.min(1, (performance.now() - heardAt) / STEP_MS);
      for (let i = 0; (i - 1) * STEP < width / 2; i++) {
        const { level, note } = history[still ? 0 : i] ?? { level: 0, note: false };
        const distance = Math.max(0, i - 1 + glide) * STEP;
        const fade = Math.sqrt(Math.max(0, 1 - distance / (width / 2)));
        const half = (level * fade * (height - BAR)) / 2;
        context.globalAlpha = fade;
        context.strokeStyle = note ? props.color : NO_NOTE;
        context.beginPath();
        for (const x of [width / 2 - distance, width / 2 + distance]) {
          context.moveTo(x, height / 2 - half);
          // Safari draws no round cap on a line without length
          context.lineTo(x, height / 2 + half + 0.01);
        }
        context.stroke();
      }
    };
    draw();
    onCleanup(() => cancelAnimationFrame(frame));
  });

  return <canvas ref={canvas} class="voice-wave" aria-hidden="true" />;
}
