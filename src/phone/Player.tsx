import { Show, createSignal } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import Icon from '../shared/Icon';
import { t } from '../shared/language';
import { saveShift } from '../shared/library';
import { formatTime, longestWord } from '../shared/text';
import KoryStage from './KoryStage';
import { colorOf } from './MicrophoneButton';
import MyResult from './MyResult';
import PlayButton from './PlayButton';
import { ReactionMenu } from './Reactions';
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
        aria-label={t().phone.position}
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
      <button aria-label={t().phone.back10} onClick={() => seek(Math.max(0, tv.state.time - SKIP_SECONDS))}>−10</button>
      <PlayButton link={props.link} />
      <button aria-label={t().phone.forward10} onClick={() => seek(tv.state.time + SKIP_SECONDS)}>+10</button>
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
    <div class="lyrics-shift" role="group" aria-label={t().phone.moveLyrics}>
      <button aria-label={t().phone.lyricsEarlier} onClick={() => move(-SHIFT_STEP_MS)}>−</button>
      <span>{t().phone.lyricsShift(tv.state.shift)}</span>
      <button aria-label={t().phone.lyricsLater} onClick={() => move(SHIFT_STEP_MS)}>+</button>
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
          {(next) => <button class="solid-button" onClick={() => send({ type: 'next' })}>{t().phone.next(next().song.title)}</button>}
        </Show>
        <button class="quiet-button" onClick={() => send({ type: 'play' })}>{t().singAgain}</button>
      </div>
    </>
  );
}

/** The host's full-screen controls for the current song. */
export default function Player(props: { link: TvLink; song: Song; onSing(): void; onClose(): void }) {
  const { tv, send } = props.link;
  return (
    <section class="player" style={{ '--color': colorOf(props.link) }}>
      <header>
        <button aria-label={t().minimize} onClick={props.onClose}>
          <Icon name="down" />
        </button>
        <button aria-label={t().exitSong} onClick={() => send({ type: 'exit' })}>
          <Icon name="close" />
        </button>
      </header>
      <div class="player-song">
        <Artwork song={props.song} large />
        <div>
          <h1 style={{ '--letters': longestWord(props.song.title) }}>{props.song.title}</h1>
          <p>{props.song.artist}</p>
        </div>
      </div>
      <Show when={!tv.state.finished} fallback={<AfterSong link={props.link} />}>
        <Scrubber link={props.link} />
        <Transport link={props.link} />
        <Show when={tv.state.hasChart}>
          <LyricsShift link={props.link} song={props.song} />
        </Show>
      </Show>
      <KoryStage link={props.link} onSing={props.onSing} />
      <ReactionMenu link={props.link} />
    </section>
  );
}
