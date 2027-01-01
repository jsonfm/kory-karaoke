const DIRECTIONS: Record<string, [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const rowOf = (element: Element) => element.closest('[data-row]');
/** A row is as easy to reach from any point above or below it, and is entered through the one of its buttons that can take the focus. */
const boxOf = (stop: Element) => {
  const { top, bottom } = stop.getBoundingClientRect();
  const { left, right } = (rowOf(stop) ?? stop).getBoundingClientRect();
  return { top, bottom, left, right };
};
const gap = (startA: number, endA: number, startB: number, endB: number) => Math.max(0, startB - endA, startA - endB);

const isInView = (stop: Element) => {
  const { top, bottom } = stop.getBoundingClientRect();
  return top >= 0 && bottom <= innerHeight;
};

/** Moves through the screen with the arrows of a remote or a keyboard, as in a console. */
export function moveFocus(event: KeyboardEvent) {
  const direction = DIRECTIONS[event.key];
  if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
  const [x, y] = direction;
  const from = document.activeElement;
  // There they move the cursor
  if (x && from instanceof HTMLInputElement && from.value) return;
  event.preventDefault();

  if (from && x && rowOf(from)) {
    const next = (x > 0 ? from.nextElementSibling : from.previousElementSibling) as HTMLElement | null;
    return next?.focus({ preventScroll: true });
  }

  const dialogs = document.querySelectorAll('dialog[open]');
  const screen = dialogs[dialogs.length - 1] ?? document.body;
  const stops = Array.from(screen.querySelectorAll<HTMLElement>('button, input, a[href]')).filter(
    (stop) => stop !== from && stop.tabIndex === 0 && !stop.matches(':disabled') && stop.getClientRects().length,
  );
  if (!from || from === screen || !screen.contains(from)) {
    return (stops.find(rowOf) ?? stops[0])?.focus();
  }

  const start = from.getBoundingClientRect();
  const middleX = (start.left + start.right) / 2;
  const middleY = (start.top + start.bottom) / 2;
  let best: HTMLElement | undefined;
  let shortest = Infinity;
  for (const stop of stops) {
    const box = boxOf(stop);
    const ahead = x ? (x > 0 ? box.left >= middleX : box.right <= middleX) : y > 0 ? box.top >= middleY : box.bottom <= middleY;
    const across = gap(start.left, start.right, box.left, box.right);
    const down = gap(start.top, start.bottom, box.top, box.bottom);
    // To the side it never jumps to another line
    if (!ahead || (x && down > 0) || across + down >= shortest) continue;
    [best, shortest] = [stop, across + down];
  }
  // A long text, or the end of the page, comes before the next stop
  if (!best || (shortest > innerHeight / 2 && !isInView(best))) {
    if (y) screen.scrollBy({ top: (y * innerHeight) / 4, behavior: 'smooth' });
    return;
  }
  best.focus();
}
