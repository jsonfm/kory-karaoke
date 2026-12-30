import { For, createSignal } from 'solid-js';
import { REACTIONS } from '../shared/protocol';

const VISIBLE_MS = 4000;
const PAUSE_MS = 200;

type Reaction = { id: number; emoji: string; name: string; left: number };

export function createReactions(nameOf: (phoneId: string) => string) {
  const [reactions, setReactions] = createSignal<Reaction[]>([]);
  const lastSent = new Map<string, number>();
  let nextId = 0;

  const react = (phoneId: string, index: number) => {
    const now = performance.now();
    if (!REACTIONS[index] || now - (lastSent.get(phoneId) ?? -Infinity) < PAUSE_MS) return;
    lastSent.set(phoneId, now);
    const id = nextId++;
    setReactions((all) => [...all, { id, emoji: REACTIONS[index].emoji, name: nameOf(phoneId), left: Math.random() }]);
    setTimeout(() => setReactions((all) => all.filter((reaction) => reaction.id !== id)), VISIBLE_MS);
  };
  return { reactions, react };
}

export default function Reactions(props: { reactions: Reaction[] }) {
  return (
    <div class="tv-reactions" aria-hidden="true">
      <For each={props.reactions}>
        {(reaction) => (
          <div style={{ left: `${reaction.left * 80}%` }}>
            {reaction.emoji}
            <span>{reaction.name}</span>
          </div>
        )}
      </For>
    </div>
  );
}
