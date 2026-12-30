import { For, Show, onCleanup } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import Backdrop from '../shared/Backdrop';
import { findTvs, type NearbyTv } from '../shared/discovery';
import { STORAGE_KEYS } from '../shared/storageKeys';

/** Room codes never contain an "i", so this address cannot clash with one. */
export const JOIN_HASH = '#unirme';
/** A portrait screen is taken for a phone. This address lets it be the TV instead. */
export const TV_HASH = '#tv';

export default function Join() {
  const lastRoom = localStorage.getItem(STORAGE_KEYS.lastRoom);
  const [tvs, setTvs] = createStore<NearbyTv[]>([]);
  onCleanup(findTvs((found) => setTvs(reconcile(found, { key: 'roomId' }))));
  const lastTv = () => tvs.find(({ roomId }) => roomId === lastRoom);
  const otherTvs = () => tvs.filter(({ roomId }) => roomId !== lastRoom);

  return (
    <main class="phone">
      <Backdrop song={null} />
      <section class="phone-message">
        <img class="phone-logo" src="logo.svg" alt="Kory Karaoke" />
        <Show when={lastRoom}>
          <a class="join-back" href={`#${lastRoom}`}>Volver a {lastTv()?.name ?? 'la TV'}</a>
        </Show>
        <h1>{lastRoom ? 'Otras TV en tu red' : 'Elige tu TV'}</h1>
        <ul class="tv-list">
          <For each={otherTvs()}>
            {(tv) => (
              <li>
                <a href={`#${tv.roomId}`}>
                  {tv.name}
                  <span>{tv.origin}</span>
                </a>
              </li>
            )}
          </For>
        </ul>
        <p role="status">{otherTvs().length ? '' : 'Buscando en tu red…'}</p>
        <p>¿No aparece? Abre el karaoke en la pantalla grande y usa el mismo wifi, o escanea su QR.</p>
        <a class="phone-link" href={TV_HASH}>Usar esta pantalla como TV</a>
      </section>
    </main>
  );
}
