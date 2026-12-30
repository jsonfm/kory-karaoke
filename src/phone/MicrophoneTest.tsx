import { Show, createEffect, createSignal } from 'solid-js';
import { GOLD, type Heard } from '../shared/Kory';
import { NOTE_LEVEL, decibels } from './microphone';
import type { TvLink } from './tvLink';

/** Ten seconds, so the six beeps of the delay test fit. */
const FRAMES = 250;
const RECENT_FRAMES = 25;
const WIDTH = FRAMES * 3;
const HEIGHT = 220;
const NOTES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

const noteName = (pitch: number) => {
  const midi = Math.round(pitch);
  return `${NOTES[midi % 12]} ${Math.floor(midi / 12) - 1}`;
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
    if (dead()) return 'No llega ningún sonido. Cierra otras apps que usen el micrófono, apágalo y enciéndelo otra vez.';
    if (singing()) return 'Te oigo y reconozco la nota.';
    if (loudest(history().slice(-RECENT_FRAMES)) > NOTE_LEVEL) return 'Oigo sonido, pero no una nota. Canta una vocal larga.';
    return 'Se oye muy bajo. Las barras deben pasar la línea roja.';
  };

  return (
    <>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />
      <p class="phone-error" role="status">{verdict()}</p>
      <dl>
        <dt>Más fuerte</dt>
        <dd>{decibels(loudest(history()))} dB en 10 s, mínimo {decibels(NOTE_LEVEL)} dB</dd>
        <dt>Última nota</dt>
        <dd>{note() === null ? 'Ninguna' : noteName(note()!)}</dd>
        <dt>Entrada</dt>
        <dd>{input()?.label}, {input()?.sampleRate} Hz</dd>
        <dt>Filtros</dt>
        <dd>{input()?.filters.join(', ') || 'Ninguno'}</dd>
      </dl>
    </>
  );
}

/** Shows what this phone hears, to tell a silent microphone from a quiet one or from a sound that is not a note. */
export default function MicrophoneTest(props: { microphone: TvLink['microphone'] }) {
  const { open, opening, error, toggle } = props.microphone;
  return (
    <section class="mic-test">
      <h2>Probar el micrófono</h2>
      <p>Canta una nota larga. Las barras son el volumen, y se ponen amarillas cuando reconozco la nota.</p>
      <button class="calibrate" disabled={opening()} onClick={toggle}>{open() ? 'Apagar micrófono' : 'Encender micrófono'}</button>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
      <Show when={open()}>
        <Reading microphone={props.microphone} />
      </Show>
    </section>
  );
}
