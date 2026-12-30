import { createEffect, on, onCleanup, onMount } from 'solid-js';
import type { Singer } from './protocol';
import { measureFrame, motion } from './motion';

/** One frame of a voice. `level` goes from 0 to 1, and `pitch` is a MIDI note. */
export type Heard = { level: number; pitch: number | null };

export const INK = '#15100f';
/** The power, and Kory when nobody lends a color. */
export const GOLD = '#ffd23f';
/** The microphone's frame rate: each echo moves out by one step per frame heard. */
const ECHO_MS = 40;
const ECHO_STEP = 0.1;
/** Room noise stays below this level. */
const QUIET = 0.3;
const LOUD = 0.9;
const LONG_NOTE_MS = 900;
const MOOD_MS = 1400;

/** Echoes cost the most: each one is a stroke across the whole screen. */
const DETAIL = {
  high: { echoes: 28, density: 2, frameMs: 0 },
  medium: { echoes: 9, density: 1.5, frameMs: 1000 / 30 },
  low: { echoes: 0, density: 1, frameMs: 1000 / 30 },
};
const FRAME_SLACK_MS = 5;

const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const strength = (level: number) => clamp((level - QUIET) / (LOUD - QUIET));

/** The character that sings with you: a ball, like the one that bounces over the words. The mouth follows the volume, the ball rises with the high notes, and gold fills it with power. */
export default function Kory(props: { heard: () => Heard; me: Singer | null; color: string; asleep: boolean }) {
  let canvas!: HTMLCanvasElement;
  let echoes: Heard[] = [];
  let heardAt = 0;
  let noteSince = Infinity;
  /** Middle of this voice, so a low voice and a high one move it the same. */
  let usualPitch: number | null = null;
  let kick = 0;
  let moodUntil = 0;

  createEffect(() => {
    const heard = props.heard();
    echoes = [heard, ...echoes.slice(0, DETAIL.high.echoes)];
    heardAt = performance.now();
    if (heard.pitch === null) noteSince = Infinity;
    else {
      noteSince = Math.min(noteSince, heardAt);
      usualPitch = mix(usualPitch ?? heard.pitch, heard.pitch, 0.01);
    }
  });

  createEffect(
    on(
      () => props.me?.judged,
      () => {
        moodUntil = performance.now() + MOOD_MS;
        if (props.me?.rating !== 'miss') kick = props.me?.rating === 'perfect' ? 9 : 5;
      },
      { defer: true },
    ),
  );

  onMount(() => {
    const context = canvas.getContext('2d')!;
    let width = 0;
    let height = 0;
    const resize = () => {
      const density = Math.min(DETAIL[motion()].density, devicePixelRatio);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * density;
      canvas.height = height * density;
      context.scale(density, density);
    };
    const resizer = new ResizeObserver(resize);
    resizer.observe(canvas);
    createEffect(on(motion, resize, { defer: true }));

    let open = 0;
    let lift = 0;
    let liftSpeed = 0;
    let gold = 0;
    let last = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      measureFrame(now);
      const still = motion() === 'low';
      const detail = DETAIL[motion()];
      if (now - last < detail.frameMs - FRAME_SLACK_MS || !width) return;
      const seconds = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      const time = still ? 0 : now / 1000;

      const { level, pitch } = props.heard();
      const loud = strength(level);
      const mood = now < moodUntil ? props.me?.rating : null;
      const powered = props.me?.powered ?? false;
      const ready = props.me?.energy === 1 && !props.asleep;

      open = mix(open, pitch === null ? loud * 0.25 : 0.25 + loud * 0.75, 1 - Math.exp(-22 * seconds));
      gold = mix(gold, powered ? 1 : (props.me?.energy ?? 0), 1 - Math.exp(-5 * seconds));
      const reach = pitch === null || usualPitch === null ? 0 : Math.tanh((pitch - usualPitch) / 6);
      liftSpeed += ((reach - lift) * 170 - liftSpeed * 12) * seconds + (still ? 0 : kick);
      kick = 0;
      lift += liftSpeed * seconds;

      const size = Math.min(width * 0.36, height * 0.36) * (1 + 0.05 * open);
      // Jumps to be tapped once the power is full
      const jump = ready ? Math.abs(Math.sin(time * 5)) : 0;
      const rise = 0.32 * lift + 0.28 * jump + 0.02 * Math.sin(time * 1.7);
      const tall = 1 + Math.min(0.14, Math.max(-0.14, 0.025 * liftSpeed)) - (ready ? 0.12 * (1 - jump) ** 2 : 0) - (mood === 'miss' ? 0.08 : 0);
      const full = powered || gold > 0.98;
      const color = full ? GOLD : props.color;

      context.clearRect(0, 0, width, height);
      context.save();
      context.translate(width / 2 + (powered ? Math.sin(time * 38) * size * 0.015 : 0), height * 0.6 - rise * size);
      context.lineCap = context.lineJoin = 'round';

      if (detail.echoes) {
        const glide = Math.min(1, (now - heardAt) / ECHO_MS);
        // Fewer echoes spread over the same distance
        const every = Math.ceil(DETAIL.high.echoes / detail.echoes);
        for (let i = Math.round(heardAt / ECHO_MS) % every; i < echoes.length; i += every) {
          const heard = strength(echoes[i].level);
          if (!heard) continue;
          context.beginPath();
          context.arc(0, 0, size * (1 + (i + glide) * ECHO_STEP), 0, 2 * Math.PI);
          context.globalAlpha = Math.max(0, 1 - i / DETAIL.high.echoes) ** 1.5 * 0.6;
          context.strokeStyle = echoes[i].pitch === null ? 'rgba(255, 255, 255, 0.4)' : color;
          context.lineWidth = mix(0.01, 0.065, heard) * size;
          context.stroke();
        }
        context.globalAlpha = 1;
      }

      context.scale(1 / tall, tall);
      context.beginPath();
      context.arc(0, 0, size, 0, 2 * Math.PI);
      context.fillStyle = color;
      context.fill();
      if (gold > 0.01 && !full) {
        context.save();
        context.clip();
        const surface = size * (1 - 2 * gold);
        // Past the ball on every side, so the clip hides the other edges
        const edge = size * 1.1;
        context.beginPath();
        context.moveTo(-edge, edge);
        for (let x = -edge; x <= edge; x += 6) context.lineTo(x, surface + Math.sin((x * 6) / size + time * 3) * size * 0.03);
        context.lineTo(edge, edge);
        context.fillStyle = GOLD;
        context.fill();
        // The singer's color can be this same yellow
        context.strokeStyle = '#fff';
        context.lineWidth = size * 0.036;
        context.stroke();
        context.restore();
      }

      context.strokeStyle = context.fillStyle = INK;
      context.lineWidth = size * 0.06;
      const eyesY = -size * 0.24;
      const blinking = !still && now % 3700 < 130;
      const blissful = mood === 'perfect' || (mood !== 'miss' && now - noteSince > LONG_NOTE_MS);
      const glance = mood === 'miss' ? size * 0.06 : 0;
      for (const side of [-1, 1]) {
        const x = side * size * 0.38 + glance;
        const eye = size * 0.115;
        context.beginPath();
        if (props.asleep || blissful || blinking) {
          const curve = (props.asleep ? 1 : blinking ? 0 : -1) * eye * 1.3;
          context.moveTo(x - eye, eyesY);
          context.quadraticCurveTo(x, eyesY + curve, x + eye, eyesY);
          context.stroke();
          continue;
        }
        context.ellipse(x, eyesY, eye * 0.88, eye * 1.2, 0, 0, 2 * Math.PI);
        context.fill();
        context.beginPath();
        context.arc(x + eye * 0.25, eyesY - eye * 0.5, eye * 0.3, 0, 2 * Math.PI);
        context.fillStyle = '#fff';
        context.fill();
        context.fillStyle = INK;
      }

      const mouthY = size * 0.14;
      const mouth = size * mix(mood === 'perfect' ? 0.42 : 0.32, 0.38 - 0.06 * lift, open);
      const smile = (mood === 'miss' ? -0.1 : mood === 'perfect' ? 0.26 : 0.17) * size;
      const upper = mix(smile, -0.26 * size, open);
      const lower = mix(smile, 0.66 * size, open);
      context.beginPath();
      context.moveTo(-mouth, mouthY);
      context.bezierCurveTo(-mouth * 0.9, mouthY + upper, mouth * 0.9, mouthY + upper, mouth, mouthY);
      context.bezierCurveTo(mouth * 0.9, mouthY + lower, -mouth * 0.9, mouthY + lower, -mouth, mouthY);
      context.stroke();
      context.fill();
      if (open > 0.2) {
        context.clip();
        context.beginPath();
        context.ellipse(0, mouthY + lower * 0.82, mouth * 0.72, lower * 0.34, 0, 0, 2 * Math.PI);
        context.fillStyle = '#ff8b7e';
        context.globalAlpha = clamp(open * 3 - 0.6);
        context.fill();
      }
      context.restore();
    };
    frame = requestAnimationFrame(draw);
    onCleanup(() => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
    });
  });

  return <canvas ref={canvas} class="kory" aria-hidden="true" />;
}
