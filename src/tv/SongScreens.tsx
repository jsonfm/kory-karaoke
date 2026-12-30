import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js';
import type { Song } from '../game/songs';
import { celebrates, verdictOf } from '../game/verdict';
import Artwork from '../shared/Artwork';
import Kory, { GOLD, type Heard } from '../shared/Kory';
import { DRUM_ROLL_MS, type Singer, type TvState } from '../shared/protocol';
import { formatPoints, formatTime, joinNames } from '../shared/text';
import { playShow } from './showMusic';

const SILENCE: Heard = { level: 0, pitch: null };
const LONG_NOTE: Heard = { level: 1, pitch: 60 };

/** Covers the video while it loads, is paused or fails. */
export function WaitingScreen(props: { song: Song; state: TvState; videoReady: boolean; connected: boolean }) {
  const silentNames = () => props.state.invited.filter((name) => !props.state.singers.some((singer) => singer.name === name));
  const status = () => {
    if (props.state.error) return props.state.error;
    if (!props.videoReady) return 'Preparando el video…';
    return `En pausa, ${formatTime(props.state.time)} de ${formatTime(props.state.duration)}`;
  };
  return (
    <section class="tv-waiting">
      <Kory heard={() => SILENCE} me={null} color={GOLD} asleep={props.videoReady && !props.state.error} />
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
            {props.state.invited.length > 1 ? 'Cantan' : 'Canta'} {joinNames(props.state.invited)}
          </p>
        </Show>
        <Show when={props.state.hasChart && silentNames().length}>
          <p class="tv-silent">Falta abrir el micrófono: {joinNames(silentNames())}</p>
        </Show>
        <Show when={props.connected && props.state.hasChart && !props.state.invited.length && !props.state.singers.length}>
          <p class="tv-silent">Abre el micrófono en tu teléfono para cantar</p>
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
    if (!revealed()) return solo() ? 'Y la nota es…' : '¿Quién gana?';
    if (solo()) return verdict().message;
    const [first, second] = ranking();
    return first?.score === second?.score ? '¡Empate!' : `¡Gana ${first.name}!`;
  };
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
      <Kory
        heard={() => (revealed() && celebrates(verdict().mood) ? LONG_NOTE : SILENCE)}
        me={null}
        color={(revealed() || solo() ? winner()?.color : null) ?? GOLD}
        asleep={false}
        pose={revealed() ? verdict().mood : 'nervous'}
      />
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
                    <span class="tv-result-name tinted" style={{ '--color': singer.color }}>{singer.name}</span>
                    <Show when={revealed()}>
                      <span class="tv-result-points">{formatPoints(singer.score)} puntos</span>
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
              Sigue {next().song.title}{next().singers.length ? `, con ${joinNames(next().singers)}` : ''}
            </p>
          )}
        </Show>
      </div>
    </section>
  );
}
