import { t } from '../shared/language';

/** How Kory reacts to a grade, and which music plays with it. */
export type Mood = 'star' | 'happy' | 'wink' | 'dizzy' | 'asleep';
/** The moods that deserve confetti and a singing Kory. */
export const celebrates = (mood: Mood) => mood === 'star' || mood === 'happy';
export type Verdict = { mood: Mood; message: string };

/** From the best grade to the worst. */
const VERDICTS: { from: number; mood: Mood }[] = [
  { from: 90, mood: 'star' },
  { from: 70, mood: 'happy' },
  { from: 45, mood: 'wink' },
  { from: 0, mood: 'dizzy' },
];

/** The score picks the message, so every screen shows the same one. */
export function verdictOf({ grade, score }: { grade: number | null; score: number }): Verdict {
  const mood = grade === null ? 'asleep' : VERDICTS.find(({ from }) => grade >= from)!.mood;
  const messages = t().verdicts[mood];
  return { mood, message: messages[score % messages.length] };
}
