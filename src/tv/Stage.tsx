import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import type { Chart, Phrase } from '../game/chart';
import Face from '../shared/band/Face';
import { createLane } from './lane';
import { t } from '../shared/language';
import type { Singer } from '../shared/protocol';
import Score from '../shared/Score';
import { ratingWord } from '../shared/text';
import MicrophoneMark from './MicrophoneMark';
import type { Session } from './session';
import type { LiveSinger, Singing } from './singing';

const SHOW_AHEAD_MS = 5000;
const LINGER_MS = 300;
/** About 30 frames per second, with some slack for uneven ones. */
const LIGHT_FRAME_MS = 1000 / 30 - 5;
const MAX_FONT_VH = 9;
const LETTER_WIDTH = 0.54;

/** Size that fits the phrase on one line across the screen. */
const fontSize = (phrase: Phrase) => {
  const letters = phrase.notes.reduce((sum, note) => sum + note.text.length, 0);
  return `${Math.min((MAX_FONT_VH * window.innerHeight) / 100, (0.88 * window.innerWidth) / (letters * LETTER_WIDTH))}px`;
};

export default function Stage(props: { chart: Chart; voices: Singing; singers: Singer[]; missing: Session['missing']; visible: boolean; light: boolean; onScored(): void }) {
  let canvas!: HTMLCanvasElement;
  let line: HTMLParagraphElement | undefined;
  const [phraseIndex, setPhraseIndex] = createSignal(0);
  const [near, setNear] = createSignal(false);
  /** A store, so each frame only touches what changed. */
  const [live, setLive] = createStore<LiveSinger[]>([]);
  const phrase = createMemo(() => props.chart.phrases[phraseIndex()]);

  onMount(() => {
    const lane = createLane(canvas, props.chart);
    let drawn = 0;
    let request = requestAnimationFrame(function frame(now) {
      request = requestAnimationFrame(frame);
      const { time, scored } = props.voices.tick(now);
      if (scored) props.onScored();
      if (!props.visible || (props.light && now - drawn < LIGHT_FRAME_MS)) return;
      drawn = now;

      const { phrases } = props.chart;
      const current = phrases.findIndex(({ end }) => end + LINGER_MS > time);
      setPhraseIndex(current < 0 ? phrases.length - 1 : current);
      setNear(current >= 0 && phrases[current].start - time < SHOW_AHEAD_MS);
      phrase().notes.forEach((note, i) => {
        const done = Math.min(1, Math.max(0, (time - note.start) / (note.end - note.start)));
        (line?.children[i] as HTMLElement | undefined)?.style.setProperty('--done', `${done * 100}%`);
      });
      setLive(reconcile(props.voices.live(time)));
      lane.draw(time, props.voices.active());
    });
    onCleanup(() => {
      cancelAnimationFrame(request);
      lane.stop();
    });
  });

  return (
    <section class="stage" classList={{ hidden: !props.visible }}>
      <canvas ref={canvas} class="stage-lane" />

      <div class="stage-singers">
        <For each={props.singers}>
          {(singer, i) => (
            <div
              class="stage-singer"
              classList={{ powered: singer.powered, hit: live[i()]?.hit }}
              style={{ '--color': singer.color }}
            >
              <Face class="stage-face" color={singer.color} singing={live[i()]?.heard} powered={singer.powered} />
              <strong>{singer.name}</strong>
              <span class="stage-score"><Score value={live[i()]?.score ?? singer.score} /></span>
              <Show when={singer.multiplier > 1 && singer.multiplier} keyed>
                {(multiplier) => <span class="stage-combo">x{multiplier}</span>}
              </Show>
              <Show
                when={singer.silent}
                fallback={
                  <div class="stage-energy">
                    <div style={{ transform: `scaleX(${singer.powered ? 1 : (live[i()]?.energy ?? singer.energy)})` }} />
                  </div>
                }
              >
                <p class="stage-notice"><MicrophoneMark status="silent" /> {t().tv.microphoneNotice.silent}</p>
              </Show>
              <Show when={singer.judged} keyed>
                <span class="stage-rating">
                  {singer.rating && ratingWord(singer.rating, singer.judged)}
                  {singer.comeback ? ` ${t().tv.comeback}` : ''}
                </span>
              </Show>
            </div>
          )}
        </For>
        <For each={props.missing}>
          {(person) => (
            <div class="stage-singer missing">
              <Face class="stage-face" color={person.color} />
              <strong>{person.name}</strong>
              <p class="stage-notice"><MicrophoneMark status={person.microphone} /> {t().tv.microphoneNotice[person.microphone]}</p>
            </div>
          )}
        </For>
      </div>

      <div class="stage-powers" role="status">
        <For each={props.singers}>
          {(singer) => (
            <Show when={singer.powered}>
              <p style={{ '--color': singer.color }}>
                {t().tv.powerOf(singer.name)} <strong>x2</strong>
              </p>
            </Show>
          )}
        </For>
      </div>

      <div class="stage-lyrics" classList={{ hidden: !near() }}>
        <Show when={phrase()} keyed>
          {(current) => (
            <p ref={line} style={{ 'font-size': fontSize(current) }}>
              <For each={current.notes}>{(note) => <span data-text={note.text}>{note.text}</span>}</For>
            </p>
          )}
        </Show>
        <p class="stage-next">{props.chart.phrases[phraseIndex() + 1]?.notes.map((note) => note.text).join('')}</p>
      </div>
    </section>
  );
}
