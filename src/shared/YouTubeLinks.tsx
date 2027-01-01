import { Show, createEffect, createMemo, createSignal, onMount } from 'solid-js';
import { parseVideoId, songFromVideo, type Song } from '../game/songs';
import Artwork from './Artwork';
import Icon from './Icon';
import { t } from './language';

/** Picks videos outside the catalog. It stays open, so many can be added in a row. */
export default function YouTubeLinks(props: { onPick(song: Song): void; onClose(): void }) {
  const [link, setLink] = createSignal('');
  const [found, setFound] = createSignal<Song | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  let input!: HTMLInputElement;
  onMount(() => input.focus());

  const video = createMemo(() => parseVideoId(link()));
  const search = createMemo(() => {
    const id = video();
    return id ? songFromVideo(id) : null;
  });
  createEffect(() => {
    const current = search();
    setFound(null);
    setError(null);
    current?.then(
      (song) => current === search() && setFound(song),
      (failure: Error) => current === search() && setError(failure.message),
    );
  });

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = search();
    if (!current) return setError(t().youTubeLinks.notAVideo);
    const song = await current.catch(() => null);
    if (!song) return;
    setLink('');
    // The sheet gives the focus back here, ready for the next link
    input.focus();
    props.onPick(song);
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
          <button type="submit">{t().youTubeLinks.choose}</button>
        </div>
        <Show when={error()}>
          <p class="phone-error" role="alert">{error()}</p>
        </Show>
      </form>
      <figure class="video-preview">
        <Show when={found()} fallback={<Icon name="play" />}>
          {(song) => (
            <>
              <Artwork song={song()} large />
              <figcaption>
                <strong>{song().title}</strong>
                <span>{song().artist}</span>
              </figcaption>
            </>
          )}
        </Show>
      </figure>
    </>
  );
}
