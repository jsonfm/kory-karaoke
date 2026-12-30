import { Show, createSignal } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import Icon from '../shared/Icon';
import { formatTime } from '../shared/text';
import { saveShift } from './library';
import MyResult from './MyResult';
import PlayButton from './PlayButton';
import PowerButton from './PowerButton';
import SingOrCheer from './SingOrCheer';
import type { TvLink } from './tvLink';

const SKIP_SECONDS = 10;
const SHIFT_STEP_MS = 100;

function Scrubber(props: { link: TvLink }) {
  const { tv, seek } = props.link;
  const [dragTime, setDragTime] = createSignal<number | null>(null);
  const time = () => dragTime() ?? tv.state.time;
  const max = () => Math.max(1, tv.state.duration);
  return (
    <div class="scrubber">
      <input
        type="range"
        aria-label="Posición de la canción"
        aria-valuetext={formatTime(time())}
        min="0"
        max={max()}
        value={time()}
        style={{ '--done': `${(100 * time()) / max()}%` }}
        onInput={(event) => setDragTime(event.currentTarget.valueAsNumber)}
        onChange={(event) => {
          seek(event.currentTarget.valueAsNumber);
          setDragTime(null);
        }}
      />
      <div>
        <span>{formatTime(time())}</span>
        <span>−{formatTime(Math.max(0, tv.state.duration - time()))}</span>
      </div>
    </div>
  );
}

function Transport(props: { link: TvLink }) {
  const { tv, seek } = props.link;
  return (
    <div class="transport">
      <button aria-label="Retroceder 10 segundos" onClick={() => seek(Math.max(0, tv.state.time - SKIP_SECONDS))}>−10</button>
      <PlayButton link={props.link} />
      <button aria-label="Adelantar 10 segundos" onClick={() => seek(tv.state.time + SKIP_SECONDS)}>+10</button>
    </div>
  );
}

function LyricsShift(props: { link: TvLink; song: Song }) {
  const { tv, shiftLyrics } = props.link;
  const move = (ms: number) => {
    const shift = tv.state.shift + ms;
    saveShift(props.song, shift);
    shiftLyrics(shift);
  };
  return (
    <div class="lyrics-shift" role="group" aria-label="Mover la letra">
      <button aria-label="Adelantar la letra" onClick={() => move(-SHIFT_STEP_MS)}>−</button>
      <span>Letra {(tv.state.shift / 1000).toFixed(1).replace('.', ',')} s</span>
      <button aria-label="Retrasar la letra" onClick={() => move(SHIFT_STEP_MS)}>+</button>
    </div>
  );
}

function AfterSong(props: { link: TvLink }) {
  const { tv, send } = props.link;
  return (
    <>
      <MyResult tv={tv} />
      <div class="after-song">
        <Show when={tv.state.turns[0]}>
          {(next) => <button class="solid-button" onClick={() => send({ type: 'next' })}>Siguiente: {next().song.title}</button>}
        </Show>
        <button class="quiet-button" onClick={() => send({ type: 'play' })}>Cantar otra vez</button>
      </div>
    </>
  );
}

/** The host's full-screen controls for the current song. */
export default function Player(props: { link: TvLink; song: Song; onClose(): void }) {
  const { tv, send, performer } = props.link;
  return (
    <section class="player">
      <button class="player-close" aria-label="Minimizar" onClick={props.onClose}>
        <Icon name="down" />
      </button>
      <Show
        when={performer()}
        fallback={
          <div class="player-art" classList={{ paused: !tv.state.playing }}>
            <Artwork song={props.song} large />
          </div>
        }
      >
        {(me) => <PowerButton me={me()} onUse={() => send({ type: 'power' })} />}
      </Show>
      <div class="player-text">
        <h1>{props.song.title}</h1>
        <p>{props.song.artist}</p>
      </div>
      <Show when={tv.state.error}>
        <p class="phone-error" role="alert">{tv.state.error}</p>
      </Show>
      <Show when={!tv.state.finished} fallback={<AfterSong link={props.link} />}>
        <Scrubber link={props.link} />
        <Transport link={props.link} />
        <Show when={tv.state.hasChart}>
          <LyricsShift link={props.link} song={props.song} />
        </Show>
      </Show>
      <SingOrCheer link={props.link} />
      <button class="player-exit" onClick={() => send({ type: 'exit' })}>Salir de la canción</button>
    </section>
  );
}
