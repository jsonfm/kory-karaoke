import { Match, Show, Switch, createEffect, createSignal, on } from 'solid-js';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import Backdrop from '../shared/Backdrop';
import { newTurn } from '../shared/library';
import Turns from '../shared/Turns';
import TurnSheet from '../shared/TurnSheet';
import { createSharedLibrary } from './createSharedLibrary';
import { JOIN_HASH } from './Join';
import { MicrophoneIcon } from './MicrophoneButton';
import { motion } from './motion';
import MotionSetting from './MotionSetting';
import MyResult from './MyResult';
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
        <h1>La sesión terminó</h1>
        <p>Para cantar otra vez, escanea el QR nuevo de la TV.</p>
      </div>
      <a class="phone-link" href={JOIN_HASH}>Escribir el código</a>
    </section>
  );
}

function Searching() {
  return (
    <section class="phone-message">
      <div role="status">
        <h1>Buscando la TV…</h1>
        <p>Deja abierto el karaoke en la pantalla grande. Si el código cambió, escanea el QR otra vez.</p>
      </div>
      <a class="phone-link" href={JOIN_HASH}>Escribir otro código</a>
    </section>
  );
}

function ResumeSinging(props: { microphone: TvLink['microphone'] }) {
  const { toggle, close, error } = props.microphone;
  return (
    <section class="phone-message resume">
      <h1>¿Sigues cantando?</h1>
      <p>La página se recargó y se cerró el micrófono.</p>
      <button class="solid-button" onClick={toggle}>Toca para seguir cantando</button>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
      <button class="quiet-button" onClick={close}>Ahora no</button>
    </section>
  );
}

function Guest(props: { link: TvLink; onSing(): void }) {
  const { tv } = props.link;
  const subtitle = () => {
    if (tv.state.song) return tv.state.song.artist;
    const host = tv.people.find((person) => person.isHost);
    return host ? `${host.name} controla el karaoke.` : 'Falta quien controla el karaoke. Elijan a alguien en la TV.';
  };
  return (
    <section class="phone-message">
      <Show when={tv.state.song}>{(song) => <Artwork song={song()} large />}</Show>
      <h1>{tv.state.song?.title ?? 'Ya estás dentro'}</h1>
      <p>{subtitle()}</p>
      <Show when={tv.state.finished}>
        <MyResult tv={tv} />
      </Show>
      <SingOrCheer link={props.link} onSing={props.onSing} />
      <Turns controls={props.link} />
      <People link={props.link} />
      <MotionSetting />
    </section>
  );
}

function MiniPlayer(props: { link: TvLink; song: Song; onOpen(): void }) {
  return (
    <div class="mini">
      <button class="mini-open" aria-label={`Abrir ${props.song.title}`} onClick={props.onOpen}>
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
  const [settingsOpen, setSettingsOpen] = createSignal(false);

  const link = createTvLink(props.roomId, (state) => {
    if (state.song) setPlayerOpen(true);
  });
  const { tv, status, microphone } = link;
  const library = createSharedLibrary(link);
  const song = () => tv.state.song;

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
  const openSettings = () => {
    browserScroll = window.scrollY;
    setSettingsOpen(true);
    window.scrollTo(0, 0);
  };
  const closeSettings = () => {
    setSettingsOpen(false);
    window.scrollTo(0, browserScroll);
  };

  return (
    <main class="phone">
      <Backdrop song={song()} still={motion() === 'low'} />

      <Switch>
        <Match when={status() === 'ended'}>
          <Ended />
        </Match>
        <Match when={status() === 'searching'}>
          <Searching />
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
          <Show
            when={settingsOpen()}
            fallback={
              <SongBrowser
                link={link}
                library={library}
                error={loadError()}
                onSing={sing}
                onPick={setPicking}
                onOpenSettings={openSettings}
              />
            }
          >
            <Settings link={link} library={library} onClose={closeSettings} />
          </Show>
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
