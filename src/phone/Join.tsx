import { For, Show, onCleanup } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import { findTvs, type NearbyTv } from '../shared/discovery';
import { t } from '../shared/language';
import LegalLinks from '../shared/Legal';
import { STORAGE_KEYS } from '../shared/storageKeys';
import { paintPage } from './paintPage';

/** Room codes never contain an "i", so this address cannot clash with one. */
export const JOIN_HASH = '#unirme';
/** A portrait screen is taken for a phone. This address lets it be the TV instead. */
export const TV_HASH = '#tv';

export default function Join() {
  paintPage(() => null);
  const lastRoom = localStorage.getItem(STORAGE_KEYS.lastRoom);
  const [tvs, setTvs] = createStore<NearbyTv[]>([]);
  onCleanup(findTvs((found) => setTvs(reconcile(found, { key: 'roomId' }))));
  const lastTv = () => tvs.find(({ roomId }) => roomId === lastRoom);
  const otherTvs = () => tvs.filter(({ roomId }) => roomId !== lastRoom);

  return (
    <main class="phone">
      <section class="phone-message">
        <img class="phone-logo" src="logo.svg" alt="Kory Karaoke" />
        <Show when={lastRoom}>
          <a class="join-back" href={`#${lastRoom}`}>{t().join.backTo(lastTv()?.name)}</a>
        </Show>
        <h1>{lastRoom ? t().join.otherTvs : t().join.chooseTv}</h1>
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
        <p role="status">{otherTvs().length ? '' : t().join.searching}</p>
        <p>{t().join.help}</p>
        <a class="phone-link" href={TV_HASH}>{t().join.useAsTv}</a>
        <LegalLinks />
      </section>
    </main>
  );
}
