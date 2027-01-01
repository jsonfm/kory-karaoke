import { Show } from 'solid-js';
import Kory, { BUST } from '../shared/Kory';
import { videoErrorText } from '../shared/text';
import HapticButton from './HapticButton';
import { colorOf, microphoneSwitch, whoSings } from './MicrophoneButton';
import type { TvLink } from './tvLink';

/** Kory rising from the bottom of the player: tapped to sing, and the one who says what is going on. */
export default function KoryStage(props: { link: TvLink; onSing(): void }) {
  const { tv, microphone } = props.link;
  const { open, heard, error } = microphone;
  const { title, hint, inSong, press } = microphoneSwitch(props.link, props.onSing);
  const alert = () => (tv.state.error ? videoErrorText(tv.state.error) : error());
  const says = () => {
    if (alert()) return alert();
    if (!tv.canSing) return whoSings(props.link);
    return open() && inSong() ? null : hint();
  };
  const kory = () => <Kory heard={heard} me={tv.me} color={colorOf(props.link)} asleep={!open()} framing={BUST} />;
  return (
    <div class="kory-stage">
      <Show when={tv.canSing} fallback={<div>{kory()}</div>}>
        <HapticButton onTap={press}>
          {kory()}
          <strong>{title()}</strong>
        </HapticButton>
      </Show>
      <Show when={says()}>
        <p role={alert() ? 'alert' : 'status'}>{says()}</p>
      </Show>
    </div>
  );
}
