import { Show } from 'solid-js';
import CharacterButton from './CharacterButton';
import MicrophoneButton, { whoSings } from './MicrophoneButton';
import Reactions from './Reactions';
import type { TvLink } from './tvLink';

/** The microphone for whoever can sing this song, their character and the reactions. */
export default function SingOrCheer(props: { link: TvLink; onSing(): void }) {
  return (
    <>
      <Show when={props.link.tv.canSing} fallback={<p class="phone-note">{whoSings(props.link)}</p>}>
        <MicrophoneButton link={props.link} onSing={props.onSing} />
      </Show>
      <CharacterButton link={props.link} />
      <Reactions link={props.link} />
    </>
  );
}
