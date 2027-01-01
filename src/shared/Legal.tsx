import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import { language, t } from './language';
import { legal, LINKS, type LegalPage } from './texts/legal';

function LegalSheet(props: { page: LegalPage; onClose(): void }) {
  let dialog!: HTMLDialogElement;
  let heading!: HTMLHeadingElement;
  onMount(() => {
    dialog.showModal();
    // The dialog focuses its first link, which is at the end
    heading.focus();
  });
  onCleanup(() => dialog.close());
  const text = () => legal[language()][props.page];
  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="legal-title"
      onClose={props.onClose}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div class="sheet-body legal">
        <h2 id="legal-title" ref={heading} tabindex="-1">{text().title}</h2>
        <p>{text().intro}</p>
        <For each={text().sections}>
          {(section) => (
            <div>
              <h3>{section.title}</h3>
              <For each={section.paragraphs}>{(paragraph) => <p>{paragraph}</p>}</For>
            </div>
          )}
        </For>
        <ul>
          <For each={text().links}>
            {({ label, to }) => (
              <li>
                <a href={LINKS[to]} target="_blank" rel="noopener">{label}</a>
              </li>
            )}
          </For>
        </ul>
        <p>{text().updated}</p>
        <button type="button" class="sheet-second" onClick={() => dialog.close()}>{t().close}</button>
      </div>
    </dialog>
  );
}

/** Opens over the page: following a link would leave the room. */
export default function LegalLinks() {
  const [page, setPage] = createSignal<LegalPage | null>(null);
  return (
    <div class="legal-links">
      <button type="button" onClick={() => setPage('privacy')}>{legal[language()].privacy.title}</button>
      <button type="button" onClick={() => setPage('terms')}>{legal[language()].terms.title}</button>
      <span>{t().about.version(__VERSION__)}</span>
      <Show when={page()} keyed>
        {(current) => <LegalSheet page={current} onClose={() => setPage(null)} />}
      </Show>
    </div>
  );
}
