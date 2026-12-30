import { For, Show, createEffect, createSignal, onCleanup, onMount } from 'solid-js';
import Backdrop from '../shared/Backdrop';
import { createLibrary } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import Catalog from './Catalog';
import { startEffects } from './effects';
import { canFullscreen, fullscreen, toggleFullscreen } from './fullscreen';
import Lobby from './Lobby';
import Reactions from './Reactions';
import { createSession, type Session } from './session';
import { Results, SongIntro, WaitingScreen } from './SongScreens';
import Stage from './Stage';

const COLOR_CHANGE_MS = 9000;
const INTRO_SECONDS = 7;
const LYRICS_LEAD_SECONDS = 5;
const POINTER_IDLE_MS = 3000;

/** True while the mouse has moved recently. */
function createPointerActivity() {
  const [active, setActive] = createSignal(false);
  let timer: number | undefined;
  const onMove = () => {
    setActive(true);
    clearTimeout(timer);
    timer = window.setTimeout(() => setActive(false), POINTER_IDLE_MS);
  };
  window.addEventListener('mousemove', onMove);
  onCleanup(() => {
    window.removeEventListener('mousemove', onMove);
    clearTimeout(timer);
  });
  return active;
}

/** An open dialog keeps the keyboard and the clicks for itself. */
const inDialog = () => document.querySelector('dialog[open]') !== null;

/** The remote's OK button arrives as Enter. */
function listenToPresses(session: Session) {
  const { state, soundReady } = session;

  const unlockSound = () => {
    session.unlockSound();
    if (canFullscreen && !fullscreen()) toggleFullscreen();
    session.resume();
  };
  const onKey = (event: KeyboardEvent) => {
    if (inDialog()) return;
    if (event.key.toLowerCase() === 'f' && canFullscreen && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) {
      return toggleFullscreen();
    }
    if (event.key === 'Escape' && state.song) return session.exitSong();
    if (event.key !== 'Enter' || event.target instanceof HTMLButtonElement) return;
    if (!soundReady()) unlockSound();
    else if (state.turns.length && (!state.song || state.finished)) session.nextTurn();
    else if (state.song) session.togglePlay();
  };
  const onClick = (event: MouseEvent) => {
    if (soundReady()) return;
    // Buttons already do their own thing, and the fullscreen one would cancel itself out
    if (inDialog() || (event.target as Element).closest('button')) session.unlockSound();
    else unlockSound();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('click', onClick);
  onCleanup(() => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('click', onClick);
  });
}

function SongControls(props: { session: Session }) {
  const { state, togglePlay, nextTurn, exitSong } = props.session;
  return (
    <div class="tv-controls">
      <button
        aria-label={state.playing ? 'Pausar' : state.finished ? 'Cantar otra vez' : 'Reproducir'}
        onClick={(event) => {
          togglePlay();
          event.currentTarget.blur();
        }}
      >
        <Icon name={state.playing ? 'pause' : 'play'} />
      </button>
      <Show when={state.turns.length > 0}>
        <button onClick={nextTurn}>
          <span>Siguiente turno</span>
        </button>
      </Show>
      <button onClick={exitSong}>
        <Icon name="close" />
        <span>Salir de la canción</span>
      </button>
    </div>
  );
}

function FullscreenButton() {
  return (
    <button
      class="tv-fullscreen"
      aria-label={fullscreen() ? 'Salir de pantalla completa' : 'Pantalla completa'}
      onClick={(event) => {
        toggleFullscreen();
        // Without focus, Enter goes back to pausing the song
        event.currentTarget.blur();
      }}
    >
      <Icon name={fullscreen() ? 'shrink' : 'expand'} />
    </button>
  );
}

export default function Tv() {
  const library = createLibrary();
  const session = createSession(library);
  const { state, phones, chart, voices, singing } = session;
  const { songs } = library;
  const [catalogOpen, setCatalogOpen] = createSignal(false);
  const [colorTurn, setColorTurn] = createSignal(1);
  const pointerActive = createPointerActivity();
  listenToPresses(session);

  const backdropSong = () => state.song ?? songs()[colorTurn() % songs().length] ?? null;
  const introVisible = () =>
    state.time < INTRO_SECONDS && (chart()?.phrases[0].start ?? Infinity) / 1000 - state.time > LYRICS_LEAD_SECONDS;

  createEffect(() => state.song && setCatalogOpen(false));

  let videoElement!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  onMount(() => {
    const effects = startEffects(canvas);
    onCleanup(effects.stop);
    session.start(videoElement, effects);

    // The lights celebrate results and powers, even when they are off over the video
    createEffect(() => {
      const powered = singing() && state.singers.some((singer) => singer.powered);
      effects.setLevel(state.finished ? 'high' : powered && state.effects === 'off' ? 'medium' : state.effects);
    });
  });

  const colorTimer = setInterval(() => setColorTurn((turn) => turn + 1), COLOR_CHANGE_MS);
  onCleanup(() => clearInterval(colorTimer));

  return (
    <main class="tv" classList={{ idle: singing() && state.time >= INTRO_SECONDS && !pointerActive() }}>
      <div class="tv-video">
        <div ref={videoElement} />
      </div>
      <Show when={!singing()}>
        <Backdrop song={backdropSong()} />
      </Show>
      <canvas ref={canvas} class="tv-effects" />

      <Show when={!state.song}>
        <Lobby session={session} songs={songs()} onOpenCatalog={() => setCatalogOpen(true)} />
      </Show>

      <Show when={chart()} keyed>
        {(current) => (
          <Stage chart={current} voices={voices} singers={state.singers} visible={singing()} onScored={session.updateSingers} />
        )}
      </Show>

      <Show when={state.finished && state.song}>{(song) => <Results song={song()} state={state} />}</Show>
      <Show when={!singing() && !state.finished && state.song}>
        {(song) => <WaitingScreen song={song()} state={state} videoReady={session.videoReady()} connected={phones().length > 0} />}
      </Show>
      <Show when={singing() && state.song}>
        {(song) => <SongIntro song={song()} state={state} visible={introVisible()} />}
      </Show>

      <Reactions reactions={session.reactions()} />

      <div class="tv-joined" role="status">
        <For each={session.justJoined()}>
          {(id) => (
            <Show when={phones().find((phone) => phone.id === id)}>
              {(phone) => <p style={{ '--color': session.colorOf(id) }}>{phone().name} se unió</p>}
            </Show>
          )}
        </For>
      </div>

      <Show when={state.calibration}>
        <section class="tv-calibration" role="status">
          <h1>{state.calibration}</h1>
        </section>
      </Show>

      <Show when={state.song}>
        <SongControls session={session} />
      </Show>
      <Show when={canFullscreen}>
        <FullscreenButton />
      </Show>
      <Show when={catalogOpen()}>
        <Catalog session={session} library={library} onClose={() => setCatalogOpen(false)} />
      </Show>
    </main>
  );
}
