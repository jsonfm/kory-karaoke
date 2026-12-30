import { createSignal } from 'solid-js';

// Safari 13 and TV Chromium before 71 only have the prefixed version
type Prefixed = {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?(): void;
  webkitRequestFullscreen?(): void;
};
const page = document as Document & Prefixed;
const root = document.documentElement as HTMLElement & Prefixed;

const active = () => Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);
const [fullscreen, setFullscreen] = createSignal(active());
for (const event of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(event, () => setFullscreen(active()));
}

export { fullscreen };
export const canFullscreen = Boolean(root.requestFullscreen ?? root.webkitRequestFullscreen);

/** Browsers only allow this in response to a press on this screen. */
export function toggleFullscreen() {
  if (active()) (page.exitFullscreen ?? page.webkitExitFullscreen)?.call(page);
  else (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root);
}
