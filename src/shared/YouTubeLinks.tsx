import { Show, createSignal, onMount } from 'solid-js';
import { parseVideoId, songFromVideo, type Song } from '../game/songs';
import Icon from './Icon';
import { t } from './language';

/** Picks videos outside the catalog. It stays open, so many can be added in a row. */
export default function YouTubeLinks(props: { onPick(song: Song): void; onClose(): void }) {
  const [link, setLink] = createSignal('');
  const [searching, setSearching] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  let input!: HTMLInputElement;
  onMount(() => input.focus());

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const video = parseVideoId(link());
    setError(video ? null : t().youTubeLinks.notAVideo);
    if (!video) return;
    setSearching(true);
    try {
      const song = await songFromVideo(video);
      setLink('');
      // The sheet gives the focus back here, ready for the next link
      input.focus();
      props.onPick(song);
    } catch (failure) {
      setError((failure as Error).message);
    }
    setSearching(false);
  };

  return (
    <>
      <button class="settings-back" onClick={props.onClose}>
        <Icon name="back" />
        {t().songs}
      </button>
      <h1>{t().addFromYouTube}</h1>
      <form onSubmit={submit}>
        <label for="video-link">{t().youTubeLinks.link}</label>
        <p>{t().youTubeLinks.help}</p>
        <div class="link-row">
          <input
            ref={input}
            id="video-link"
            placeholder="https://youtu.be/…"
            value={link()}
            onInput={(event) => setLink(event.currentTarget.value)}
            inputmode="url"
            autocomplete="off"
          />
          <button type="submit" disabled={searching()}>{t().youTubeLinks.choose}</button>
        </div>
        <Show when={error()}>
          <p class="phone-error" role="alert">{error()}</p>
        </Show>
      </form>
    </>
  );
}
