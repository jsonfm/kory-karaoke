import { Match, Show, Switch, createSignal, onMount, type JSX } from 'solid-js';
import type { Song } from '../game/songs';
import { CALM } from '../shared/band/acting';
import Band from '../shared/band/Band';
import { KORY } from '../shared/band/characters';
import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { NAME_LENGTH } from '../shared/ids';
import { WHOLE } from '../shared/Kory';
import { t } from '../shared/language';
import { newTurn } from '../shared/library';
import { About, Confetti, EndSession, ImportCharts, LanguageSetting, LightMode, LiveVoice, MicrophoneDelay, TvGraphics } from '../shared/settings';
import { songColor } from '../shared/songColor';
import Turns from '../shared/Turns';
import TurnSheet from '../shared/TurnSheet';
import YouTubeLinks from '../shared/YouTubeLinks';
import { People, RoomQr } from './Lobby';
import type { Session } from './session';
import SongSelect, { createSelection, Filters } from './SongSelect';

function TvName(props: { session: Session }) {
  const { tvName, renameTv } = props.session;
  let input!: HTMLInputElement;
  const rename = (event: SubmitEvent) => {
    event.preventDefault();
    renameTv(input.value);
    input.value = tvName();
    input.blur();
  };
  return (
    <form onSubmit={rename}>
      <label for="tv-name">{t().tv.name}</label>
      <p>{t().tv.nameHelp}</p>
      <div class="link-row">
        <input id="tv-name" ref={input} value={tvName()} maxlength={NAME_LENGTH} autocomplete="off" />
        <button type="submit">{t().save}</button>
      </div>
    </form>
  );
}

/** A round button that says what it does while it is pointed at. */
function HeaderButton(props: { icon: Parameters<typeof Icon>[0]['name']; label: string; onClick(): void }) {
  return (
    <button class="select-tool" onClick={props.onClick}>
      <Icon name={props.icon} />
      <span>{props.label}</span>
    </button>
  );
}

function Page(props: { onBack(): void; children: JSX.Element }) {
  return (
    <div class="library settings">
      <button class="settings-back" onClick={props.onBack}>
        <Icon name="back" />
        {t().songs}
      </button>
      {props.children}
    </div>
  );
}

/** Songs, queue and settings on the big screen. The QR stays in view with the songs, so people can still join. */
export default function Catalog(props: { session: Session; library: Library; onClose(): void }) {
  const { state, roomId, pin, people, controls } = props.session;
  const [picking, setPicking] = createSignal<Song | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [chosenView, setView] = createSignal<'songs' | 'links' | 'turns' | 'settings'>('songs');
  const view = () => (chosenView() === 'turns' && !state.turns.length ? 'songs' : chosenView());
  const selection = createSelection(props.library);
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());

  const backToSongs = () => setView('songs');
  const goBack = (event: Event) => {
    if (view() === 'songs') return;
    event.preventDefault();
    backToSongs();
  };

  const addTurn = async (song: Song, singers: number[], now: boolean) => {
    setPicking(null);
    setError(null);
    try {
      controls.send({ type: 'addTurn', now, ...(await newTurn(song, singers)) });
    } catch (failure) {
      setError((failure as Error).message);
    }
  };

  return (
    <dialog
      ref={dialog}
      class="tv-catalog"
      aria-label={t().tv.catalog}
      style={{ '--song': songColor(selection.selected() ?? null) }}
      onCancel={goBack}
      onClose={props.onClose}
    >
      <div class="tv-field" />
      <Switch>
        <Match when={view() === 'songs'}>
          <div class="select">
            <header>
              <Filters library={props.library} />
              <div class="select-tools">
                <Show when={state.turns.length}>
                  <button class="toggle" onClick={() => setView('turns')}>
                    {t().turns.title} <strong>{state.turns.length}</strong>
                  </button>
                </Show>
                <HeaderButton icon="plus" label={t().addFromYouTube} onClick={() => setView('links')} />
                <HeaderButton icon="settings" label={t().settings} onClick={() => setView('settings')} />
                <HeaderButton icon="close" label={t().close} onClick={() => dialog.close()} />
              </div>
            </header>
            <SongSelect library={props.library} selection={selection} error={error()} onPick={setPicking} onAddLink={() => setView('links')} />
            <div class="select-join">
              <People session={props.session} />
              <RoomQr roomId={roomId()} />
              <p>PIN <strong>{pin()}</strong></p>
            </div>
          </div>
        </Match>
        <Match when={view() === 'links'}>
          <div class="links">
            <YouTubeLinks onPick={setPicking} onClose={backToSongs} />
            <div class="links-singer">
              <Band framing={WHOLE} actors={[{ key: KORY.id, character: KORY, live: () => CALM }]} />
            </div>
            <p class="links-phone">{t().tv.pasteFromPhone}</p>
            <div class="select-join">
              <RoomQr roomId={roomId()} />
              <p>PIN <strong>{pin()}</strong></p>
            </div>
          </div>
        </Match>
        <Match when={view() === 'turns'}>
          <Page onBack={backToSongs}>
            <Turns controls={controls} />
          </Page>
        </Match>
        <Match when={view() === 'settings'}>
          <Page onBack={backToSongs}>
            <h1>{t().settings}</h1>
            <TvName session={props.session} />
            <LanguageSetting controls={controls} />
            <ImportCharts library={props.library} />
            <LiveVoice controls={controls} />
            <TvGraphics controls={controls} />
            <LightMode controls={controls} />
            <Confetti controls={controls} />
            <Show when={state.singers.length}>
              <MicrophoneDelay controls={controls} />
            </Show>
            <EndSession
              onEnd={() => {
                controls.send({ type: 'end' });
                dialog.close();
              }}
            />
            <About />
          </Page>
        </Match>
      </Switch>

      <Show when={picking()} keyed>
        {(song) => (
          <TurnSheet
            song={song}
            people={people()}
            onAdd={(singers, now) => addTurn(song, singers, now)}
            onClose={() => setPicking(null)}
          />
        )}
      </Show>
    </dialog>
  );
}
