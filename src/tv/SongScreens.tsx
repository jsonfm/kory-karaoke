import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js';
import type { Song } from '../game/songs';
import { verdictOf } from '../game/verdict';
import Artwork from '../shared/Artwork';
import { CALM } from '../shared/band/acting';
import Band from '../shared/band/Band';
import { KORY, characterOf } from '../shared/band/characters';
import Face from '../shared/band/Face';
import { t } from '../shared/language';
import { DRUM_ROLL_MS, type Singer, type TvState } from '../shared/protocol';
import { formatPoints, formatTime, joinNames, videoErrorText } from '../shared/text';
import { playShow } from './showMusic';

/** Steps between singers. The more there are, the closer together they stand. */
const stepOf = (singers: number) => 1.9 - 0.15 * Math.max(0, singers - 1);
const framing = (singers: number) => ({ columns: 1, rows: 1, width: stepOf(singers) * singers + 1.6, height: 4.5, bottom: 0, floor: 0.08 });
/** From left to right, every other one a bit behind. */
const inLine = (index: number, singers: number): [number, number] => [(index - (singers - 1) / 2) * stepOf(singers), (index % 2) * 0.8];

/** Covers the video while it loads, is paused or fails. */
export function WaitingScreen(props: { song: Song; state: TvState; videoReady: boolean; connected: boolean }) {
  const colors = () => (props.state.singers.length ? props.state.singers.map(({ color }) => color) : [KORY.color]);
  const silentNames = () => props.state.invited.filter((name) => !props.state.singers.some((singer) => singer.name === name));
  const status = () => {
    if (props.state.error) return videoErrorText(props.state.error);
    if (!props.videoReady) return t().tv.loadingVideo;
    return t().tv.pausedAt(formatTime(props.state.time), formatTime(props.state.duration));
  };
  return (
    <section class="tv-waiting">
      <Band
        framing={framing(colors().length)}
        actors={colors().map((color, index) => ({
          key: color,
          character: characterOf(color),
          live: () => ({ ...CALM, asleep: props.videoReady && !props.state.error }),
          spot: inLine(index, colors().length),
        }))}
      />
      <div class="tv-song">
        <Artwork song={props.song} large />
        <div>
          <h1>{props.song.title}</h1>
          <p>{props.song.artist}</p>
        </div>
      </div>
      <div class="tv-status">
        <Show when={props.state.invited.length}>
          <p class="tv-invited">
            {t().tv.sings(joinNames(props.state.invited), props.state.invited.length)}
          </p>
        </Show>
        <Show when={props.state.hasChart && silentNames().length}>
          <p class="tv-silent">{t().tv.silent(joinNames(silentNames()))}</p>
        </Show>
        <Show when={props.connected && props.state.hasChart && !props.state.invited.length && !props.state.singers.length}>
          <p class="tv-silent">{t().tv.openMicrophone}</p>
        </Show>
        <p class="tv-says" role="status">{status()}</p>
      </div>
    </section>
  );
}

/** Title and progress over the video, before the lyrics start. */
export function SongIntro(props: { song: Song; state: TvState; visible: boolean }) {
  return (
    <section class="tv-now" classList={{ visible: props.visible }} aria-hidden={!props.visible}>
      <Artwork song={props.song} large />
      <div class="tv-now-text">
        <h1>{props.song.title}</h1>
        <p>{props.song.artist}</p>
        <div class="tv-progress">
          <span>{formatTime(props.state.time)}</span>
          <div class="tv-bar">
            <div style={{ transform: `scaleX(${props.state.duration ? props.state.time / props.state.duration : 0})` }} />
          </div>
          <span>{formatTime(props.state.duration)}</span>
        </div>
      </div>
    </section>
  );
}

export const winnerOf = (singers: Singer[]): Singer | undefined => [...singers].sort((a, b) => b.score - a.score)[0];

/** Counts up to the best grade during the drum roll. */
function createCount(top: () => number) {
  const [count, setCount] = createSignal(0);
  const began = performance.now();
  let request = requestAnimationFrame(function step(now) {
    const progress = Math.min(1, Math.max(0, (now - began) / DRUM_ROLL_MS));
    // Slower at the end, for suspense
    setCount(Math.floor(top() * (1 - (1 - progress) ** 2)));
    if (progress < 1) request = requestAnimationFrame(step);
  });
  onCleanup(() => cancelAnimationFrame(request));
  return count;
}

export function Results(props: { state: TvState }) {
  const revealed = () => props.state.revealed;
  const solo = () => props.state.singers.length === 1;
  const winner = () => winnerOf(props.state.singers);
  const verdict = () => verdictOf(winner() ?? { grade: null, score: 0 });
  /** In the order of the stage until the grades are out. */
  const ranking = () => {
    const singers = props.state.singers.map((singer, i) => ({ ...singer, award: props.state.awards[i] }));
    return revealed() ? singers.sort((a, b) => b.score - a.score) : singers;
  };
  const headline = () => {
    if (!revealed()) return solo() ? t().tv.gradeIs : t().tv.whoWins;
    if (solo()) return verdict().message;
    return tied() ? t().tv.tie : t().tv.wins(ranking()[0].name);
  };
  const tied = () => ranking()[0]?.score === ranking()[1]?.score;
  /** In line until the winner takes a step forward, with the others behind. */
  const spotOf = (singer: Singer): [number, number] => {
    const { singers } = props.state;
    if (!revealed() || solo() || tied()) return inLine(singers.indexOf(singer), singers.length);
    const step = stepOf(singers.length);
    const center = singers.length % 2 ? 0 : step * 0.35;
    if (singer === winner()) return [center, -1.2];
    const place = singers.filter((other) => other !== winner()).indexOf(singer);
    return [center + (place % 2 ? 1 : -1) * (place < 2 ? step : step * 1.65), place < 2 ? 1.5 : 3];
  };
  const actors = () =>
    props.state.singers.map((singer) => ({
      key: singer.color,
      character: characterOf(singer.color),
      live: () => ({ ...CALM, pose: revealed() ? verdictOf(singer).mood : ('nervous' as const) }),
      spot: spotOf(singer),
    }));
  const count = createCount(() => winner()?.grade ?? 0);
  const Grade = (grade: { value: number | null }) => (
    <>
      {grade.value === null ? '?' : revealed() ? grade.value : Math.min(grade.value, count())}
      <small>/100</small>
    </>
  );

  // A page reloaded on the results shows them without the music
  onMount(() => {
    if (revealed()) return;
    const show = playShow(DRUM_ROLL_MS, verdict().mood);
    if (!show) return;
    onCleanup(show.stop);
    // The microphones measure their delay with beeps
    createEffect(on(() => props.state.calibration !== null, show.pause, { defer: true }));
  });

  return (
    <section class="tv-results">
      <Band framing={framing(props.state.singers.length)} actors={actors()} />
      <div>
        <Show when={solo()}>
          <p class="tv-grade"><Grade value={winner()!.grade} /></p>
        </Show>
        <Show when={headline()} keyed>{(text) => <h1>{text}</h1>}</Show>
        <Show when={revealed() || !solo()}>
          <ol>
            <For each={ranking()}>
              {(singer, place) => (
                <li style={{ 'animation-delay': `${0.25 + place() * 0.2}s` }}>
                  <div>
                    <Face color={singer.color} />
                    <span class="tv-result-name">{singer.name}</span>
                    <Show when={revealed()}>
                      <span class="tv-result-points">{t().points(formatPoints(singer.score))}</span>
                    </Show>
                    <Show when={!solo()}>
                      <strong><Grade value={singer.grade} /></strong>
                    </Show>
                  </div>
                  <Show when={revealed()}>
                    <p>
                      <b>{singer.award?.title}</b> {singer.award?.detail}
                    </p>
                  </Show>
                </li>
              )}
            </For>
          </ol>
        </Show>
        <Show when={revealed() && props.state.turns[0]}>
          {(next) => (
            <p class="tv-next">
              {t().tv.upNext(next().song.title, joinNames(next().singers))}
            </p>
          )}
        </Show>
      </div>
    </section>
  );
}
