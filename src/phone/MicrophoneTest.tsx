import { Show, createEffect, createSignal } from 'solid-js';
import { GOLD, type Heard } from '../shared/Kory';
import { t } from '../shared/language';
import { decibels } from '../shared/voice';
import { NOTE_LEVEL } from './microphone';
import type { TvLink } from './tvLink';

/** Ten seconds, so the six beeps of the delay test fit. */
const FRAMES = 250;
const RECENT_FRAMES = 25;
const WIDTH = FRAMES * 3;
const HEIGHT = 220;

const noteName = (pitch: number) => {
  const midi = Math.round(pitch);
  return `${t().microphoneTest.noteNames[midi % 12]} ${Math.floor(midi / 12) - 1}`;
};
const loudest = (frames: Heard[]) => Math.max(0, ...frames.map(({ level }) => level));

function Reading(props: { microphone: TvLink['microphone'] }) {
  const { heard, dead, singing, input } = props.microphone;
  const [history, setHistory] = createSignal<Heard[]>([]);
  const [note, setNote] = createSignal<number | null>(null);
  let canvas!: HTMLCanvasElement;

  createEffect(() => {
    const frame = heard();
    setHistory((frames) => [...frames.slice(1 - FRAMES), frame]);
    if (frame.pitch !== null) setNote(frame.pitch);
  });

  createEffect(() => {
    const context = canvas.getContext('2d')!;
    const frames = history();
    context.clearRect(0, 0, WIDTH, HEIGHT);
    frames.forEach(({ level, pitch }, i) => {
      context.fillStyle = pitch === null ? '#fff' : GOLD;
      context.fillRect(WIDTH - (frames.length - i) * 3, HEIGHT * (1 - level), 2, HEIGHT * level);
    });
    context.fillStyle = '#ff5d73';
    context.fillRect(0, HEIGHT * (1 - NOTE_LEVEL), WIDTH, 4);
  });

  const verdict = () => {
    if (dead()) return t().microphoneTest.dead;
    if (singing()) return t().microphoneTest.note;
    if (loudest(history().slice(-RECENT_FRAMES)) > NOTE_LEVEL) return t().microphoneTest.noNote;
    return t().microphoneTest.quiet;
  };

  return (
    <>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />
      <p class="phone-error" role="status">{verdict()}</p>
      <dl>
        <dt>{t().microphoneTest.loudest}</dt>
        <dd>{t().microphoneTest.loudestValue(decibels(loudest(history())), decibels(NOTE_LEVEL))}</dd>
        <dt>{t().microphoneTest.lastNote}</dt>
        <dd>{note() === null ? t().microphoneTest.noLastNote : noteName(note()!)}</dd>
        <dt>{t().microphoneTest.input}</dt>
        <dd>{input()?.label}, {input()?.sampleRate} Hz</dd>
        <dt>{t().microphoneTest.filters}</dt>
        <dd>{input()?.filters.map((name) => t().microphoneTest.filterNames[name]).join(', ') || t().none}</dd>
      </dl>
    </>
  );
}

/** Shows what this phone hears, to tell a silent microphone from a quiet one or from a sound that is not a note. */
export default function MicrophoneTest(props: { microphone: TvLink['microphone'] }) {
  const { open, opening, error, toggle } = props.microphone;
  return (
    <section class="mic-test">
      <h2>{t().microphoneTest.title}</h2>
      <p>{t().microphoneTest.help}</p>
      <button class="calibrate" disabled={opening()} onClick={toggle}>{open() ? t().microphoneTest.turnOff : t().microphoneTest.turnOn}</button>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
      <Show when={open()}>
        <Reading microphone={props.microphone} />
      </Show>
    </section>
  );
}
