import { For, Show, createMemo } from 'solid-js';
import { renderSVG } from 'uqr';
import type { Song } from '../game/songs';
import Artwork from '../shared/Artwork';
import Icon from '../shared/Icon';
import { turnSingers } from '../shared/text';
import type { Session } from './session';

const WALL_COLUMNS = 3;
/** The animation has a fixed duration: more covers would move faster. */
const WALL_COVERS = 9;
const TURNS_ON_SCREEN = 4;

/** In development the screen runs on localhost, and the local server adds ?lan= with the address for phones. */
function phoneUrl() {
  const lan = new URLSearchParams(location.search).get('lan');
  if (lan && /^[\d.]+:\d+$/.test(lan)) return `https://${lan}/`;
  return `${location.origin}${location.pathname}`;
}

function CoverWall(props: { songs: Song[]; light: boolean }) {
  const columns = createMemo(() => {
    // Spread over the catalog, which is sorted by artist
    const step = Math.ceil(props.songs.length / WALL_COVERS);
    const covers = props.songs.filter((_, index) => index % step === 0);
    return Array.from({ length: WALL_COLUMNS }, (_, column) => {
      const songs = covers.filter((_, index) => index % WALL_COLUMNS === column);
      // Two copies in a row: when the first one ends, the animation restarts without a visible jump
      return [...songs, ...songs];
    });
  });
  return (
    <div class="wall" aria-hidden="true">
      <For each={columns()}>
        {(songs) => (
          <div class="wall-column">
            <For each={songs}>{(song) => <Artwork song={song} large={!props.light} />}</For>
          </div>
        )}
      </For>
    </div>
  );
}

export function RoomQr(props: { roomId: string }) {
  return (
    <div
      class="tv-qr"
      role="img"
      aria-label="Código QR para entrar"
      innerHTML={renderSVG(`${phoneUrl()}#${props.roomId}`, { border: 1 })}
    />
  );
}

function Welcome(props: { session: Session }) {
  const { state, roomId, tvName, pin, status, phones, host, soundReady } = props.session;
  const message = () => {
    if (status() === 'unsupported') return 'Este navegador no puede conectarse con teléfonos. Prueba con otro.';
    if (status() === 'connecting') return 'Preparando la sala…';
    if (phones().length === 0 && state.turns.length && soundReady()) return 'Pulsa OK para empezar. Quien entre con su teléfono canta con puntaje.';
    if (phones().length === 0) return 'Usa la cámara de tu teléfono. Quien entra primero controla el karaoke.';
    if (!phones().some((phone) => phone.id === host())) return 'Falta quien controla el karaoke. Elige a otra persona en la lista.';
    if (state.turns.length) return 'Todo listo. Empieza el siguiente turno desde el teléfono.';
    return phones().length === 1
      ? 'Un teléfono conectado. Elige la primera canción.'
      : `${phones().length} teléfonos conectados. Elijan la primera canción.`;
  };
  return (
    <section class="tv-hero">
      <p class="tv-brand">
        <img src="logo.svg" alt="Kory Karaoke" /> en <strong class="tv-name">{tvName()}</strong>
      </p>
      <div class="tv-entry">
        <RoomQr roomId={roomId()} />
        <p class="tv-pin">
          PIN <strong>{pin()}</strong>
        </p>
      </div>
      <h1>Escanea y entra</h1>
      <p role="status">{message()}</p>
      <p class="tv-code">
        O abre {phoneUrl().replace(/\/$/, '')} y elige <strong class="tv-name">{tvName()}</strong>
      </p>
    </section>
  );
}

function NextTurns(props: { session: Session }) {
  const { state } = props.session;
  return (
    <Show when={state.turns.length > 0}>
      <section class="tv-turns">
        <h2>Próximos turnos</h2>
        <ol>
          <For each={state.turns.slice(0, TURNS_ON_SCREEN)}>
            {(turn) => (
              <li>
                <Artwork song={turn.song} />
                <div>
                  <strong>{turn.song.title}</strong>
                  <span>{turnSingers(turn.singers)}</span>
                </div>
              </li>
            )}
          </For>
        </ol>
        <Show when={state.turns.length > TURNS_ON_SCREEN}>
          <p>Y {state.turns.length - TURNS_ON_SCREEN} más</p>
        </Show>
      </section>
    </Show>
  );
}

export function People(props: { session: Session }) {
  const { phones, host, colorOf, giveControl } = props.session;
  const initial = (name: string) => Array.from(name)[0]?.toUpperCase();
  return (
    <Show when={phones().length > 0}>
      <section class="tv-people">
        <h2>En la sala</h2>
        <Show when={phones().some((phone) => phone.id !== host())}>
          <p>Elige quién controla el karaoke</p>
        </Show>
        <ul>
          <For each={phones()}>
            {(phone) => {
              const person = (
                <>
                  <span class="tv-initial" aria-hidden="true" style={{ '--color': colorOf(phone.id) }}>{initial(phone.name)}</span>
                  <strong>{phone.name}</strong>
                </>
              );
              return (
                <li>
                  <Show when={phone.id === host()} fallback={<button class="tv-person" onClick={() => giveControl(phone.id)}>{person}</button>}>
                    <div class="tv-person">
                      {person}
                      <span class="tv-host">Controla</span>
                    </div>
                  </Show>
                </li>
              );
            }}
          </For>
        </ul>
      </section>
    </Show>
  );
}

/** What the TV shows between songs. */
export default function Lobby(props: { session: Session; songs: Song[]; onOpenCatalog(): void }) {
  return (
    <>
      <CoverWall songs={props.songs} light={props.session.state.light} />
      <div class="tv-lobby">
        <Welcome session={props.session} />
        <div class="tv-side">
          <NextTurns session={props.session} />
          <People session={props.session} />
        </div>
        <div class="tv-controls">
          {/* Browsers only allow sound after a press on this screen, and the phone cannot do it */}
          <Show when={!props.session.soundReady()}>
            <p class="tv-sound">Pulsa OK para activar el sonido</p>
          </Show>
          <button
            class="tv-open-catalog"
            onClick={(event) => {
              // Without focus, Enter goes back to starting the next turn
              event.currentTarget.blur();
              props.onOpenCatalog();
            }}
          >
            <Icon name="search" />
            <span>Canciones</span>
          </button>
        </div>
      </div>
    </>
  );
}
