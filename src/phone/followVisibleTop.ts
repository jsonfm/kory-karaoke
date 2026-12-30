import { onCleanup } from 'solid-js';

/**
 * Full-screen views start at `--visible-top`. Brave on iPhone sometimes leaves the top of the page under the status bar,
 * where nobody can tap it or scroll to it, and only the visual viewport tells.
 */
export function followVisibleTop() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const update = () => {
    // Zooming in also moves the viewport, but then the view must stay in place
    const top = viewport.scale > 1 ? 0 : Math.max(0, viewport.offsetTop);
    document.documentElement.style.setProperty('--visible-top', `${top}px`);
  };
  update();
  viewport.addEventListener('scroll', update);
  viewport.addEventListener('resize', update);
  onCleanup(() => {
    viewport.removeEventListener('scroll', update);
    viewport.removeEventListener('resize', update);
  });
}
