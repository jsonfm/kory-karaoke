import { Show } from 'solid-js';
import MicrophoneButton, { whoSings } from './MicrophoneButton';
import Reactions from './Reactions';
import type { TvLink } from './tvLink';

/** The microphone for whoever can sing this song, and reactions for whoever is not singing. */
export default function SingOrCheer(props: { link: TvLink; onSing(): void }) {
  return (
    <>
      <Show when={props.link.tv.canSing} fallback={<p class="phone-note">{whoSings(props.link)}</p>}>
        <MicrophoneButton link={props.link} onSing={props.onSing} />
      </Show>
      <Reactions link={props.link} />
    </>
  );
}
