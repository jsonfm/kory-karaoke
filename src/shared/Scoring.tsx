import { Show } from 'solid-js';
import type { Song } from '../game/songs';
import Icon from './Icon';
import { t } from './language';

/** Songs with notes stand out with the bars that the big screen draws for them. */
export default function Scoring(props: { song: Song }) {
  return (
    <Show when={props.song.chart} fallback={props.song.lrclib_id && <span class="scoring">{props.song.pitch_class_masks ? t().catalog.harmony : t().catalog.rhythm}</span>}>
      <span class="scoring pitch"><Icon name="notes" />{t().catalog.pitch}</span>
    </Show>
  );
}
