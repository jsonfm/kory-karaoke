import { For, Show, createMemo, createSignal, onCleanup } from 'solid-js';
import { renderSVG } from 'uqr';
import Artwork from '../shared/Artwork';
import { CALM } from '../shared/band/acting';
import Band from '../shared/band/Band';
import { BAND, KORY } from '../shared/band/characters';
import Face from '../shared/band/Face';
import Icon from '../shared/Icon';
import { t } from '../shared/language';
import { MIN_VOLUME } from '../shared/protocol';
import { turnSingers } from '../shared/text';
import { loudness, strength } from '../shared/voice';
import MicrophoneMark, { isProblem } from './MicrophoneMark';
import type { Session } from './session';

const TURNS_ON_SCREEN = 3;

/** In development the screen runs on localhost, and the local server adds ?lan= with the address for phones. */
function phoneUrl() {
  const lan = new URLSearchParams(location.search).get('lan');
  if (lan && /^[\d.]+:\d+$/.test(lan)) return `https://${lan}/`;
  return `${location.origin}${location.pathname}`;
}

export function RoomQr(props: { roomId: string }) {
  return (
    <div
      class="tv-qr"
      role="img"
      aria-label={t().tv.qr}
      innerHTML={renderSVG(`${phoneUrl()}#${props.roomId}`, { border: 1 })}
    />
  );
}

function Welcome(props: { session: Session }) {
  const { state, roomId, tvName, pin, status, phones, host, soundReady } = props.session;
  const message = () => {
    if (status() === 'unsupported') return t().tv.unsupported;
    if (status() === 'elsewhere') return t().tv.elsewhereHelp;
    if (status() === 'connecting') return t().tv.connecting;
    if (phones().length === 0 && state.turns.length && soundReady()) return t().tv.pressToStart;
    if (phones().length === 0) return t().tv.useCamera;
    if (!phones().some((phone) => phone.id === host())) return t().tv.noHost;
    if (state.turns.length) return t().tv.ready;
    return t().tv.connected(phones().length);
  };
  return (
    <section class="tv-hero">
      <RoomQr roomId={roomId()} />
      <p class="tv-brand">
        <img src="logo.svg" alt="Kory Karaoke" /> {t().tv.on} <strong class="tv-name">{tvName()}</strong>
      </p>
      <h1>{status() === 'elsewhere' ? t().tv.elsewhere : t().tv.scan}</h1>
      <div class="tv-enter">
        <p class="tv-pin">
          PIN <strong>{pin()}</strong>
        </p>
        <p role="status">{message()}</p>
      </div>
      <p class="tv-code">
        {t().tv.orOpen(phoneUrl().replace(/\/$/, ''))} <strong class="tv-name">{tvName()}</strong>
      </p>
    </section>
  );
}

const upright = matchMedia('(max-aspect-ratio: 1/1)');

/** The singers of whoever is in the room, each one on stage from the moment its person joins. Until then, Kory waits alone. A press on one shows what can be done with its people. */
function LineUp(props: { session: Session }) {
  const { phones, host, colorOf, justJoined, giveControl, microphones, voices } = props.session;
  const [perRow, setPerRow] = createSignal(BAND.length);
  const arrange = () => setPerRow(upright.matches ? BAND.length / 2 : BAND.length);
  arrange();
  // Old browsers lack addEventListener here
  upright.addListener(arrange);
  onCleanup(() => upright.removeListener(arrange));
  const peopleWith = (color: string) => phones().filter((phone) => colorOf(phone.id) === color);
  const onStage = createMemo(() => {
    const singers = BAND.filter(({ color }) => peopleWith(color).length);
    return singers.length ? singers : [KORY];
  });
  const [chosen, setChosen] = createSignal<string | null>(null);
  /** Of the loudest person with this color, when a big room repeats them. */
  const voiceIn = (color: string) => {
    const heard = peopleWith(color).map(({ id }) => voices.voiceOf(id)).filter((voice) => voice !== null);
    const loudest = heard.sort((a, b) => b.volume - a.volume)[0];
    return loudest ? { loud: strength(loudness(loudest.volume)), singing: loudest.pitch !== null && loudest.volume >= MIN_VOLUME } : {};
  };
  const Plate = (plate: { id: string; name: string }) => {
    const status = () => microphones[plate.id] ?? 'closed';
    return (
      <>
        <MicrophoneMark status={status()} /> {plate.name}
        <Show when={isProblem(status())}>
          <span class="lineup-problem">{t().tv.microphoneNotice[status()]}</span>
        </Show>
      </>
    );
  };
  const columns = () => Math.min(onStage().length, perRow());
  const rows = () => Math.ceil(onStage().length / columns());
  return (
    <section class="lineup" aria-label={t().inTheRoom} style={{ '--columns': columns(), '--rows': rows() }}>
      <Band
        framing={{ columns: columns(), rows: rows(), sides: 0.25, width: 3, height: 4.5, bottom: 0, floor: phones().length ? 0.21 : 0.06 }}
        actors={onStage().map((character) => ({
          key: character.id,
          character,
          live: () => ({ ...CALM, ...voiceIn(character.color), pose: peopleWith(character.color).some(({ id }) => justJoined().includes(id)) ? 'happy' : undefined }),
        }))}
      />
      <ul>
        <For each={onStage()}>
          {({ color }) => (
            <li
              style={{ '--color': color }}
              classList={{ pickable: peopleWith(color).some(({ id }) => id !== host()) }}
              onClick={() => setChosen(chosen() === color ? null : color)}
            >
              <For each={peopleWith(color)}>
                {(phone) => (
                  <Show
                    when={phone.id === host()}
                    fallback={
                      <>
                        <Show when={chosen() === color}>
                          <button class="lineup-hand-over" aria-label={t().people.handOverTo(phone.name)} onClick={() => giveControl(phone.id)}>{t().people.handOver}</button>
                        </Show>
                        <button aria-expanded={chosen() === color}><Plate id={phone.id} name={phone.name} /></button>
                      </>
                    }
                  >
                    <p>
                      <Plate id={phone.id} name={phone.name} />
                      <span>{t().people.master}</span>
                    </p>
                  </Show>
                )}
              </For>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}

function NextTurns(props: { session: Session }) {
  const { state } = props.session;
  return (
    <Show when={state.turns.length > 0}>
      <section class="tv-turns">
        <h2>{t().tv.nextTurns}</h2>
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
          <p>{t().tv.more(state.turns.length - TURNS_ON_SCREEN)}</p>
        </Show>
      </section>
    </Show>
  );
}

/** Who is connected. A press on a name hands over the control. */
export function People(props: { session: Session }) {
  const { phones, host, colorOf, giveControl } = props.session;
  return (
    <Show when={phones().length > 0}>
      <section class="tv-people">
        <h2>{t().inTheRoom}</h2>
        <ul>
          <For each={phones()}>
            {(phone) => (
              <li>
                <button
                  aria-label={phone.id === host() ? undefined : t().people.handOverTo(phone.name)}
                  disabled={phone.id === host()}
                  onClick={() => giveControl(phone.id)}
                >
                  <Face color={colorOf(phone.id)} />
                  <span class="tv-people-name">{phone.name}</span>
                  <Show when={phone.id === host()}>
                    <span class="tv-people-host">{t().people.master}</span>
                  </Show>
                </button>
              </li>
            )}
          </For>
        </ul>
      </section>
    </Show>
  );
}

/** What the TV shows between songs. Until someone arrives it is a title screen, with Kory as large as it can be. */
export default function Lobby(props: { session: Session; onOpenCatalog(): void }) {
  const { state, phones, soundReady } = props.session;
  return (
    <div class="tv-lobby" classList={{ title: !phones().length && !state.turns.length, queued: state.turns.length > 0 }}>
      <LineUp session={props.session} />
      <Welcome session={props.session} />
      <NextTurns session={props.session} />
      <div class="tv-controls">
        {/* Browsers only allow sound after a press on this screen, and the phone cannot do it. Without a turn there is nothing to hear */}
        <Show when={state.turns.length && !soundReady()}>
          <p class="tv-sound">{t().tv.pressForSound}</p>
        </Show>
        <button classList={{ main: !state.turns.length || soundReady() }} onClick={props.onOpenCatalog}>
          <Icon name="search" />
          <span>{t().songs}</span>
        </button>
      </div>
    </div>
  );
}
