import Icon from '../shared/Icon';
import type { MicrophoneStatus } from '../shared/protocol';

/** Closed is normal for whoever only watches, so only the problems stand out. */
export const isProblem = (status: MicrophoneStatus) => status !== 'open' && status !== 'closed';

/** Beside a name: how the microphone of that person is. */
export default function MicrophoneMark(props: { status: MicrophoneStatus }) {
  return (
    <i class="mic-mark" classList={{ closed: props.status === 'closed' }}>
      <Icon name={props.status === 'open' ? 'mic' : props.status === 'closed' ? 'micOff' : 'alert'} />
    </i>
  );
}
