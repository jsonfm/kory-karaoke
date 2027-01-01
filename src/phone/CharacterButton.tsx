import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import { BAND, type Character } from '../shared/band/characters';
import Face from '../shared/band/Face';
import { pictureOf } from '../shared/band/pictures';
import { t } from '../shared/language';
import type { TvLink } from './tvLink';

/** Stays open after a tap, to try several while looking at the TV. */
function CharacterSheet(props: { link: TvLink; onClose(): void }) {
  const { tv, chooseCharacter } = props.link;
  const nameOf = ({ id }: Character) => t().character.names[id];
  const ownerOf = ({ color }: Character) =>
    tv.freeColors.includes(color) ? undefined : tv.people.find((person) => person.color === color)?.name;
  const waits = () => tv.state.song && tv.me && tv.me.color !== tv.color;
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());
  // Closing gives the focus back, and removing it does not
  onCleanup(() => dialog.close());

  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="character-title"
      onClose={props.onClose}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div class="sheet-body">
        <h2 id="character-title">{t().character.choose}</h2>
        <p class="character-detail" role="status">{waits() ? t().character.nextSong : t().character.onTv}</p>
        <div class="characters" role="group" aria-labelledby="character-title">
          <For each={BAND}>
            {(character) => (
              <button
                aria-pressed={tv.color === character.color}
                aria-label={ownerOf(character) && t().character.taken(nameOf(character), ownerOf(character)!)}
                disabled={!tv.freeColors.includes(character.color)}
                onClick={() => chooseCharacter(character.color)}
              >
                <img src={pictureOf(character)} alt="" />
                <span>{ownerOf(character) ?? nameOf(character)}</span>
              </button>
            )}
          </For>
        </div>
        <button class="sheet-main" onClick={() => dialog.close()}>{t().character.done}</button>
      </div>
    </dialog>
  );
}

/** Who this person is on the TV, and the way to be another one. */
export default function CharacterButton(props: { link: TvLink }) {
  const [choosing, setChoosing] = createSignal(false);
  return (
    <>
      <button class="change-character with-face" onClick={() => setChoosing(true)}>
        <Face color={props.link.tv.color} />
        {t().character.change}
      </button>
      <Show when={choosing()}>
        <CharacterSheet link={props.link} onClose={() => setChoosing(false)} />
      </Show>
    </>
  );
}
