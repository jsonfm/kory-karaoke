import { Show } from 'solid-js';
import { NAME_LENGTH, PIN_LENGTH } from '../shared/ids';
import { t } from '../shared/language';
import LegalLinks from '../shared/Legal';
import { phoneName } from './identity';
import { JOIN_HASH } from './Join';
import type { TvLink } from './tvLink';

/** The first time a phone enters a TV: who they are, and the PIN on the big screen. */
export default function EnterPin(props: { link: TvLink }) {
  const { tvInfo, pinCheck, pair } = props.link;
  let nameInput!: HTMLInputElement;
  let pinInput!: HTMLInputElement;
  const enter = (event: SubmitEvent) => {
    event.preventDefault();
    pair(nameInput.value, pinInput.value);
  };

  return (
    <form class="phone-message enter-pin" onSubmit={enter}>
      <img class="phone-logo" src="logo.svg" alt="Kory Karaoke" />
      <h1>{t().join.enterTv(tvInfo()?.name ?? 'TV')}</h1>
      <p>{tvInfo()?.origin}</p>
      <label for="singer-name">{t().join.yourName}</label>
      <input id="singer-name" ref={nameInput} required pattern=".*\S.*" value={phoneName()} maxlength={NAME_LENGTH} autocomplete="given-name" />
      <label for="tv-pin">{t().join.pin}</label>
      <input
        id="tv-pin"
        class="pin"
        ref={pinInput}
        required
        inputmode="numeric"
        maxlength={PIN_LENGTH}
        pattern={`[0-9]{${PIN_LENGTH}}`}
        title={t().join.pinFormat(PIN_LENGTH)}
        autocomplete="off"
        aria-describedby="pin-help"
      />
      <p id="pin-help">{t().join.pinHelp}</p>
      <Show when={pinCheck() === 'wrong'}>
        <p class="phone-error" role="alert">{t().join.wrongPin}</p>
      </Show>
      <button class="solid-button" disabled={pinCheck() === 'checking'}>{t().join.enter}</button>
      <p>{t().about.accept}</p>
      <LegalLinks />
      <a class="phone-link" href={JOIN_HASH}>{t().join.seeOtherTvs}</a>
    </form>
  );
}
