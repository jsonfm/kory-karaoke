import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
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

function InsecureSheet(props: { tv: NearbyTv; onClose(): void }) {
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());
  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="insecure-title"
      onClose={props.onClose}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div class="sheet-body">
        <h2 id="insecure-title">{t().join.insecureQuestion(props.tv.name)}</h2>
        <p>{t().join.insecureDetail}</p>
        <button class="sheet-main" onClick={() => (location.hash = props.tv.roomId)}>{t().join.enterAnyway}</button>
        <button class="sheet-second" onClick={() => dialog.close()}>{t().cancel}</button>
      </div>
    </dialog>
  );
}

const isSecure = (tv: NearbyTv) => tv.origin.startsWith('https:');

/** The search may not find the last TV, and its room can still be open. So its link works without `tv`. */
function TvLink(props: { roomId: string; tv?: NearbyTv; isLast?: boolean; onClick?(event: MouseEvent): void }) {
  return (
    <li>
      <a href={`#${props.roomId}`} onClick={(event) => props.onClick?.(event)}>
        <Show when={props.isLast}>
          <span class="go-back">{t().join.goBack}</span>
        </Show>
        {props.tv?.name ?? t().join.lastTv}
        <Show when={props.tv}>
          {(tv) => (
            <>
              <span>{tv().origin}</span>
              <Show when={!isSecure(tv())}>
                <span class="insecure">{t().join.insecure}</span>
              </Show>
            </>
          )}
        </Show>
      </a>
    </li>
  );
}

export default function Join() {
  paintPage(() => null);
  const lastRoom = localStorage.getItem(STORAGE_KEYS.lastRoom);
  const [tvs, setTvs] = createStore<NearbyTv[]>([]);
  onCleanup(findTvs((found) => setTvs(reconcile(found, { key: 'roomId' }))));
  const [insecureTv, setInsecureTv] = createSignal<NearbyTv>();
  const askFirst = (event: MouseEvent, tv: NearbyTv) => {
    if (isSecure(tv)) return;
    event.preventDefault();
    setInsecureTv({ ...tv });
  };
  const lastTv = () => tvs.find(({ roomId }) => roomId === lastRoom);
  // They answer in any order, and a row that moves gets the tap meant for another
  const otherTvs = () =>
    tvs
      .filter(({ roomId }) => roomId !== lastRoom)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.roomId.localeCompare(b.roomId));

  return (
    <main class="phone">
      <section class="phone-message">
        <img class="phone-logo" src="logo.svg" alt="Kory Karaoke" />
        <h1>{t().join.chooseTv}</h1>
        <p class="searching" role="status">{t().join.searching}</p>
        <ul class="tv-list">
          <Show when={lastRoom}>
            {(roomId) => <TvLink roomId={roomId()} tv={lastTv()} isLast />}
          </Show>
          <For each={otherTvs()}>
            {(tv) => <TvLink roomId={tv.roomId} tv={tv} onClick={(event) => askFirst(event, tv)} />}
          </For>
        </ul>
        <p class="join-help">{t().join.help}</p>
        <a class="phone-link" href={TV_HASH}>{t().join.useAsTv}</a>
        <LegalLinks />
      </section>
      <Show when={insecureTv()}>
        {(tv) => <InsecureSheet tv={tv()} onClose={() => setInsecureTv()} />}
      </Show>
    </main>
  );
}
