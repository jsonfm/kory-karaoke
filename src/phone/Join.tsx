import { Show, createSignal } from 'solid-js';
import Backdrop from '../shared/Backdrop';
import { ROOM_CODE_LENGTH } from '../shared/ids';
import { STORAGE_KEYS } from '../shared/storageKeys';

/** Room codes never contain an "i", so this address cannot clash with one. */
export const JOIN_HASH = '#unirme';
/** A portrait screen is taken for a phone. This address lets it be the TV instead. */
export const TV_HASH = '#tv';

export default function Join() {
  const lastRoom = localStorage.getItem(STORAGE_KEYS.lastRoom);
  const [code, setCode] = createSignal('');
  const join = (event: SubmitEvent) => {
    event.preventDefault();
    location.hash = code().toLowerCase();
  };

  return (
    <main class="phone">
      <Backdrop song={null} />
      <form class="phone-message" onSubmit={join}>
        <Show when={lastRoom}>
          <a class="join-back" href={`#${lastRoom}`}>Volver a la TV</a>
        </Show>
        <h1>
          <label for="room-code">Escribe el código de la TV</label>
        </h1>
        <p>Está debajo del QR, en la pantalla grande.</p>
        <div class="link-row join-row">
          <input
            id="room-code"
            required
            maxlength={ROOM_CODE_LENGTH}
            pattern={`[A-Za-z0-9]{${ROOM_CODE_LENGTH}}`}
            title={`${ROOM_CODE_LENGTH} letras o números`}
            autocomplete="off"
            autocapitalize="characters"
            spellcheck={false}
            value={code()}
            onInput={(event) => setCode(event.currentTarget.value)}
          />
          <button type="submit">Entrar</button>
        </div>
        <a class="phone-link" href={TV_HASH}>Usar esta pantalla como TV</a>
      </form>
    </main>
  );
}
