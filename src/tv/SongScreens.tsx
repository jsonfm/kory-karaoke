import { For, Show } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import Kory, { GOLD, type Heard } from '../shared/Kory';
import type { TvState } from '../shared/protocol';
import Score from '../shared/Score';
import { formatTime, joinNames } from '../shared/text';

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

export function Results(props: { state: TvState }) {
  const ranking = () =>
    props.state.singers.map((singer, i) => ({ ...singer, award: props.state.awards[i] })).sort((a, b) => b.score - a.score);
  const headline = () => {
    const [first, second] = ranking();
    if (!second) return '¡Bien cantado!';
    return first.score === second.score ? '¡Empate!' : `¡Gana ${first.name}!`;
  };
  return (
    <section class="tv-results">
      <Kory heard={() => LONG_NOTE} me={null} color={ranking()[0]?.color ?? GOLD} asleep={false} />
      <div>
        <h1>{headline()}</h1>
        <ol>
          <For each={ranking()}>
            {(singer, place) => (
              <li style={{ 'animation-delay': `${0.25 + place() * 0.2}s` }}>
                <div>
                  <span class="tv-result-name tinted" style={{ '--color': singer.color }}>{singer.name}</span>
                  <strong><Score value={singer.score} /></strong>
                </div>
                <p>
                  <b>{singer.award?.title}</b> {singer.award?.detail}
                </p>
              </li>
            )}
          </For>
        </ol>
        <Show when={props.state.turns[0]}>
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
