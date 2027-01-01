import { Show } from 'solid-js';
import type { Song } from '../game/songs';
import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { t } from '../shared/language';
import Turns from '../shared/Turns';
import MicrophoneButton from './MicrophoneButton';
import SongCatalog from './SongCatalog';
import type { TvLink } from './tvLink';

/** The host's home screen. The library lives outside, so its filter survives opening the player. */
export default function SongBrowser(props: {
  link: TvLink;
  library: Library;
  error: string | null;
  onSing(): void;
  onPick(song: Song): void;
  onAddLink(): void;
  onOpenSettings(): void;
}) {
  return (
    <div class="library" classList={{ 'with-mini': props.link.tv.state.song !== null }}>
      <header class="library-header">
        <h1>{t().songs}</h1>
        <button onClick={props.onOpenSettings}>
          <Icon name="settings" />
          {t().settings}
        </button>
      </header>
      <p class="role">
        {t().phone.youControl}
        <Show when={props.link.tv.people.length > 1}>
          <button onClick={props.onOpenSettings}>{t().people.handOver}</button>
        </Show>
      </p>

      <SongCatalog library={props.library} error={props.error} onPick={props.onPick} onAddLink={props.onAddLink}>
        <MicrophoneButton link={props.link} onSing={props.onSing} />
        <Turns controls={props.link} />
        <button class="add-link" onClick={props.onAddLink}>
          <Icon name="plus" />
          {t().addFromYouTube}
        </button>
      </SongCatalog>
    </div>
  );
}
