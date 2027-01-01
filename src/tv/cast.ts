import { createSignal } from 'solid-js';
import { COLORS } from './singing';

/** Which singer each person is, by its color. Nobody repeats one while there are enough for everyone in the room. */
export function createCast(present: () => string[]) {
  /** Includes people who already left: they get theirs back if it is still free. */
  const [colors, setColors] = createSignal(new Map<string, string>());
  const give = (phoneId: string, color: string) => setColors(new Map(colors()).set(phoneId, color));
  const othersThan = (phoneId: string) => present().filter((id) => id !== phoneId);
  const usedBy = (color: string, phoneIds: string[]) => phoneIds.filter((id) => colors().get(id) === color).length;

  /** The ones this person can have, with their own. */
  const freeFor = (phoneId: string) => {
    const others = othersThan(phoneId);
    return others.length >= COLORS.length ? COLORS : COLORS.filter((color) => !usedBy(color, others));
  };

  return {
    colorOf: (phoneId: string) => colors().get(phoneId)!,
    freeFor,
    give,
    arrive(phoneId: string, favorite?: string) {
      const free = freeFor(phoneId);
      const others = othersThan(phoneId);
      const everyone = [...colors().keys()];
      const [leastUsed] = [...free].sort((a, b) => usedBy(a, others) - usedBy(b, others) || usedBy(a, everyone) - usedBy(b, everyone));
      give(phoneId, [colors().get(phoneId), favorite].find((color) => color && free.includes(color)) ?? leastUsed);
    },
    /** Two people can ask for the same one at once: the first gets it. */
    choose(phoneId: string, color: string) {
      if (freeFor(phoneId).includes(color)) give(phoneId, color);
    },
    clear: () => setColors(new Map()),
  };
}
