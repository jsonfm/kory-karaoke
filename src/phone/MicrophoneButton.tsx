import { Show } from 'solid-js';
import Icon from '../shared/Icon';
import Kory, { BUST } from '../shared/Kory';
import { t } from '../shared/language';
import { joinNames } from '../shared/text';
import HapticButton from './HapticButton';
import type { TvLink } from './tvLink';

export const colorOf = (link: TvLink) => link.tv.me?.color ?? link.tv.color;

/** For whoever cannot sing the song, because it is reserved for others. */
export const whoSings = ({ tv }: TvLink) =>
  t().microphone.nowSings(joinNames(tv.state.invited), tv.state.invited.length);

/** What the microphone's button says and does, in any shape. */
export function microphoneSwitch(link: TvLink, onSing: () => void) {
  const { tv, microphone } = link;
  const { open, opening, toggle } = microphone;
  const inSong = () => tv.state.song && !tv.state.finished;
  return {
    inSong,
    title() {
      if (opening()) return t().microphone.opening;
      if (!open()) return t().microphone.sing;
      return inSong() ? t().microphone.backToSinging : t().microphone.ready;
    },
    hint() {
      if (opening()) return t().microphone.acceptPermission;
      if (!open()) return tv.state.voiceLevel === 'off' ? t().microphone.voiceStays : t().microphone.voiceOnTv;
      return inSong() ? t().microphone.stillOn : t().microphone.tapToTurnOff;
    },
    press() {
      if (!open() || !inSong()) void toggle();
      if (inSong()) onSing();
    },
  };
}

/** The way into the singing screen, where the microphone is turned off. Without a song, it only turns the microphone on and off. */
export default function MicrophoneButton(props: { link: TvLink; onSing(): void }) {
  const { tv, microphone } = props.link;
  const { open, heard, error } = microphone;
  const { title, hint, press } = microphoneSwitch(props.link, props.onSing);
  return (
    <div class="mic">
      <HapticButton class={open() ? 'mic-panel on' : 'mic-panel'} onTap={press}>
        <Kory heard={heard} me={tv.me} color={colorOf(props.link)} asleep={!open()} framing={BUST} />
        <span>
          <strong>{title()}</strong>
          <span>{hint()}</span>
        </span>
      </HapticButton>
      <Show when={error()}>
        <p class="phone-error" role="alert">{error()}</p>
      </Show>
    </div>
  );
}

/** A switch for the microphone where only an icon fits. */
export function MicrophoneIcon(props: { link: TvLink }) {
  const { open, heard, toggle } = props.link.microphone;
  return (
    <button
      class="mic-icon"
      classList={{ on: open() }}
      style={{ '--color': colorOf(props.link), '--level': heard().level }}
      role="switch"
      aria-checked={open()}
      aria-label={t().microphone.title}
      onClick={toggle}
    >
      <Icon name={open() ? 'mic' : 'micOff'} />
    </button>
  );
}
