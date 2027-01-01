import Icon from '../shared/Icon';
import { t } from '../shared/language';
import type { TvLink } from './tvLink';

export default function PlayButton(props: { link: TvLink }) {
  const { tv, send } = props.link;
  return (
    <button
      class="play"
      aria-label={tv.state.playing ? t().pause : t().play}
      onClick={() => send({ type: tv.state.playing ? 'pause' : 'play' })}
    >
      <Icon name={tv.state.playing ? 'pause' : 'play'} />
    </button>
  );
}
