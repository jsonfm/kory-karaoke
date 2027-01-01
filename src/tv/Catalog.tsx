import { Match, Show, Switch, createSignal, onMount } from 'solid-js';
import type { Song } from '../game/songs';
import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { NAME_LENGTH } from '../shared/ids';
import { t } from '../shared/language';
import { newTurn } from '../shared/library';
import { About, Confetti, EndSession, ImportCharts, LanguageSetting, LightMode, LiveVoice, MicrophoneDelay, TvGraphics } from '../shared/settings';
import SongCatalog from '../shared/SongCatalog';
import Turns from '../shared/Turns';
import TurnSheet from '../shared/TurnSheet';
import YouTubeLinks from '../shared/YouTubeLinks';
import { People, RoomQr } from './Lobby';
import type { Session } from './session';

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

/** Songs, queue and settings on the big screen. The QR stays in view, so people can still join. */
export default function Catalog(props: { session: Session; library: Library; onClose(): void }) {
  const { state, roomId, pin, people, controls } = props.session;
  const [picking, setPicking] = createSignal<Song | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [view, setView] = createSignal<'songs' | 'links' | 'settings'>('songs');
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());

  let songsScroll = 0;
  const open = (next: 'links' | 'settings') => {
    songsScroll = dialog.scrollTop;
    setView(next);
    dialog.scrollTop = 0;
  };
  const backToSongs = () => {
    setView('songs');
    dialog.scrollTop = songsScroll;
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
    <dialog ref={dialog} class="tv-catalog" aria-label={t().tv.catalog} onClose={props.onClose}>
      <div class="tv-catalog-columns">
        <Switch>
          <Match when={view() === 'songs'}>
            <div class="library">
              <header class="library-header">
                <h1>{t().songs}</h1>
                <button onClick={() => open('links')}>
                  <Icon name="plus" />
                  {t().addFromYouTube}
                </button>
                <button onClick={() => open('settings')}>
                  <Icon name="settings" />
                  {t().settings}
                </button>
              </header>
              <SongCatalog library={props.library} error={error()} onPick={setPicking} onAddLink={() => open('links')} />
            </div>
          </Match>
          <Match when={view() === 'links'}>
            <div class="library">
              <YouTubeLinks onPick={setPicking} onClose={backToSongs} />
            </div>
          </Match>
          <Match when={view() === 'settings'}>
            <div class="library settings">
              <button class="settings-back" onClick={backToSongs}>
                <Icon name="back" />
                {t().songs}
              </button>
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
            </div>
          </Match>
        </Switch>

        <aside>
          <button class="tv-catalog-close" onClick={() => dialog.close()}>
            <Icon name="close" />
            {t().close}
          </button>
          <RoomQr roomId={roomId()} />
          <p>
            {t().tv.scanToSing} <strong>{pin()}</strong>
          </p>
          <People session={props.session} />
          <Turns controls={controls} />
        </aside>
      </div>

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
