import { Show } from 'solid-js';
import { NAME_LENGTH, PIN_LENGTH } from '../shared/ids';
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
      <h1>Entrar a {tvInfo()?.name}</h1>
      <p>{tvInfo()?.origin}</p>
      <label for="singer-name">Tu nombre</label>
      <input id="singer-name" ref={nameInput} required pattern=".*\S.*" value={phoneName()} maxlength={NAME_LENGTH} autocomplete="given-name" />
      <label for="tv-pin">PIN de la TV</label>
      <input
        id="tv-pin"
        class="pin"
        ref={pinInput}
        required
        inputmode="numeric"
        maxlength={PIN_LENGTH}
        pattern={`[0-9]{${PIN_LENGTH}}`}
        title={`${PIN_LENGTH} números`}
        autocomplete="off"
        aria-describedby="pin-help"
      />
      <p id="pin-help">Está en la pantalla grande, junto al QR.</p>
      <Show when={pinCheck() === 'wrong'}>
        <p class="phone-error" role="alert">Ese no es el PIN. Míralo otra vez en la TV.</p>
      </Show>
      <button class="solid-button" disabled={pinCheck() === 'checking'}>Entrar</button>
      <a class="phone-link" href={JOIN_HASH}>Ver otras TV</a>
    </form>
  );
}
