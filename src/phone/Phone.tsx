import { Match, Show, Switch, createEffect, createSignal, on } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import { t } from '../shared/language';
import { newTurn } from '../shared/library';
import { About, PhoneGraphics } from '../shared/settings';
import Turns from '../shared/Turns';
import TurnSheet from '../shared/TurnSheet';
import YouTubeLinks from '../shared/YouTubeLinks';
import { createSharedLibrary } from './createSharedLibrary';
import EnterPin from './EnterPin';
import { JOIN_HASH } from './Join';
import Leave from './Leave';
import { MicrophoneIcon } from './MicrophoneButton';
import MicrophoneTest from './MicrophoneTest';
import MyResult from './MyResult';
import { paintPage } from './paintPage';
import People from './People';
import PlayButton from './PlayButton';
import Player from './Player';
import Settings from './Settings';
import Sing from './Sing';
import SingOrCheer from './SingOrCheer';
import SongBrowser from './SongBrowser';
import { createTvLink, type TvLink } from './tvLink';

function Ended() {
  return (
    <section class="phone-message">
      <div role="status">
        <h1>{t().join.ended}</h1>
        <p>{t().join.endedHelp}</p>
      </div>
      <a class="phone-link" href={JOIN_HASH}>{t().join.seeTvs}</a>
    </section>
  );
}

function Searching() {
  return (
    <section class="phone-message">
      <img class="phone-logo" src="logo.svg" alt="Kory Karaoke" />
      <div role="status">
        <h1>{t().join.searchingTv}</h1>
        <p>{t().join.searchingTvHelp}</p>
      </div>
      <a class="phone-link" href={JOIN_HASH}>{t().join.seeTvs}</a>
    </section>
  );
}

function ResumeSinging(props: { microphone: TvLink['microphone'] }) {
  const { toggle, close, error } = props.microphone;
  return (
    <section class="phone-message resume">
      <h1>{t().phone.stillSinging}</h1>
      <p>{t().phone.reloaded}</p>
      <button class="solid-button" onClick={toggle}>{t().phone.keepSinging}</button>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
      <button class="quiet-button" onClick={close}>{t().phone.notNow}</button>
    </section>
  );
}

function Guest(props: { link: TvLink; onSing(): void }) {
  const { tv, send } = props.link;
  const host = () => tv.people.find((person) => person.isHost);
  const subtitle = () => {
    if (tv.state.song) return tv.state.song.artist;
    return host() ? t().phone.hostControls(host()!.name) : t().phone.noHost;
  };
  return (
    <section class="phone-message">
      <div class="top-bar">
        <Leave link={props.link} />
      </div>
      <Show when={tv.state.song}>{(song) => <Artwork song={song()} large />}</Show>
      <h1>{tv.state.song?.title ?? t().phone.joined}</h1>
      <p>{subtitle()}</p>
      <Show when={!host()}>
        <button class="solid-button take-control" onClick={() => send({ type: 'takeControl' })}>{t().phone.takeControl}</button>
      </Show>
      <Show when={tv.state.finished}>
        <MyResult tv={tv} />
      </Show>
      <SingOrCheer link={props.link} onSing={props.onSing} />
      <Turns controls={props.link} />
      <People link={props.link} />
      <MicrophoneTest microphone={props.link.microphone} />
      <PhoneGraphics />
      <About />
    </section>
  );
}

function MiniPlayer(props: { link: TvLink; song: Song; onOpen(): void }) {
  return (
    <div class="mini">
      <button class="mini-open" aria-label={t().phone.openSong(props.song.title)} onClick={props.onOpen}>
        <Artwork song={props.song} />
        <span>
          <strong>{props.song.title}</strong>
          <span>{props.song.artist}</span>
        </span>
      </button>
      <Show when={props.link.tv.canSing}>
        <MicrophoneIcon link={props.link} />
      </Show>
      <PlayButton link={props.link} />
    </div>
  );
}

export default function Phone(props: { roomId: string }) {
  const [picking, setPicking] = createSignal<Song | null>(null);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [playerOpen, setPlayerOpen] = createSignal(false);
  const [singOpen, setSingOpen] = createSignal(true);
  const [view, setView] = createSignal<'songs' | 'links' | 'settings'>('songs');

  const link = createTvLink(props.roomId, (state) => {
    if (state.song) setPlayerOpen(true);
  });
  const { tv, status, microphone } = link;
  const library = createSharedLibrary(link);
  const song = () => tv.state.song;
  paintPage(song);

  // A turn can start from the TV, and whoever sings needs to see their power
  createEffect(on(link.performer, (me) => me && setPlayerOpen(true)));
  createEffect(on([microphone.open, () => song()?.youtube_video_id], () => setSingOpen(true)));
  const sing = () => {
    setPlayerOpen(true);
    setSingOpen(true);
  };
  const songToSing = () =>
    singOpen() && microphone.open() && tv.canSing && !tv.state.finished && (playerOpen() || !tv.isHost) && song();

  const addTurn = async (singers: number[], now: boolean) => {
    const picked = picking()!;
    setPicking(null);
    setLoadError(null);
    try {
      link.send({ type: 'addTurn', now, ...(await newTurn(picked, singers)) });
      if (now) setPlayerOpen(true);
    } catch (error) {
      setLoadError((error as Error).message);
    }
  };

  let browserScroll = 0;
  const open = (next: 'links' | 'settings') => {
    browserScroll = window.scrollY;
    setView(next);
    window.scrollTo(0, 0);
  };
  const backToSongs = () => {
    setView('songs');
    window.scrollTo(0, browserScroll);
  };

  return (
    <main class="phone">
      <Switch>
        <Match when={status() === 'ended'}>
          <Ended />
        </Match>
        <Match when={status() === 'searching'}>
          <Searching />
        </Match>
        <Match when={status() === 'locked'}>
          <EnterPin link={link} />
        </Match>
        <Match when={microphone.interrupted()}>
          <ResumeSinging microphone={microphone} />
        </Match>
        <Match when={songToSing()}>
          {(current) => <Sing link={link} song={current()} onClose={() => setSingOpen(false)} />}
        </Match>
        <Match when={!tv.isHost}>
          <Guest link={link} onSing={sing} />
        </Match>
        <Match when={playerOpen() && song()}>
          {(current) => <Player link={link} song={current()} onSing={sing} onClose={() => setPlayerOpen(false)} />}
        </Match>
        <Match when={true}>
          <Switch>
            <Match when={view() === 'songs'}>
              <SongBrowser
                link={link}
                library={library}
                error={loadError()}
                onSing={sing}
                onPick={setPicking}
                onAddLink={() => open('links')}
                onOpenSettings={() => open('settings')}
              />
            </Match>
            <Match when={view() === 'links'}>
              <div class="library" classList={{ 'with-mini': song() !== null }}>
                <YouTubeLinks onPick={setPicking} onClose={backToSongs} />
                <Turns controls={link} />
              </div>
            </Match>
            <Match when={view() === 'settings'}>
              <Settings link={link} library={library} onClose={backToSongs} />
            </Match>
          </Switch>
          <Show when={song()}>
            {(current) => <MiniPlayer link={link} song={current()} onOpen={() => setPlayerOpen(true)} />}
          </Show>
        </Match>
      </Switch>

      <Show when={tv.isHost && picking()} keyed>
        {(next) => <TurnSheet song={next} people={tv.people} onAdd={addTurn} onClose={() => setPicking(null)} />}
      </Show>
    </main>
  );
}
