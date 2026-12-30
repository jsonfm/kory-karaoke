import { Show, createSignal, onMount } from 'solid-js';
import type { Song } from '../game/songs';
import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { newTurn } from '../shared/library';
import { EndSession, ImportCharts, Lights, MicrophoneDelay } from '../shared/settings';
import SongCatalog from '../shared/SongCatalog';
import Turns from '../shared/Turns';
import TurnSheet from '../shared/TurnSheet';
import { People, RoomQr } from './Lobby';
import type { Session } from './session';

/** Songs, queue and settings on the big screen. The QR stays in view, so people can still join. */
export default function Catalog(props: { session: Session; library: Library; onClose(): void }) {
  const { state, roomId, people, controls } = props.session;
  const [picking, setPicking] = createSignal<Song | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());

  const openSettings = (open: boolean) => {
    setSettingsOpen(open);
    dialog.scrollTop = 0;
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
    <dialog ref={dialog} class="tv-catalog" aria-label="Canciones y ajustes" onClose={props.onClose}>
      <div class="tv-catalog-columns">
        <Show
          when={settingsOpen()}
          fallback={
            <div class="library">
              <header class="library-header">
                <h1>Canciones</h1>
                <button onClick={() => openSettings(true)}>
                  <Icon name="settings" />
                  Ajustes
                </button>
              </header>
              <SongCatalog library={props.library} error={error()} onPick={setPicking} />
            </div>
          }
        >
          <div class="library settings">
            <button class="settings-back" onClick={() => openSettings(false)}>
              <Icon name="back" />
              Canciones
            </button>
            <h1>Ajustes</h1>
            <ImportCharts library={props.library} />
            <Lights controls={controls} />
            <Show when={state.singers.length}>
              <MicrophoneDelay controls={controls} />
            </Show>
            <EndSession
              onEnd={() => {
                controls.send({ type: 'end' });
                dialog.close();
              }}
            />
          </div>
        </Show>

        <aside>
          <button class="tv-catalog-close" onClick={() => dialog.close()}>
            <Icon name="close" />
            Cerrar
          </button>
          <RoomQr roomId={roomId()} />
          <p>
            Escanea para cantar, o usa el código <strong>{roomId().toUpperCase()}</strong>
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
