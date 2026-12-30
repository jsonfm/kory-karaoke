/** How Kory reacts to a grade, and which music plays with it. */
export type Mood = 'star' | 'happy' | 'wink' | 'dizzy' | 'asleep';
/** The moods that deserve confetti and a singing Kory. */
export const celebrates = (mood: Mood) => mood === 'star' || mood === 'happy';
export type Verdict = { mood: Mood; message: string };

/** From the best grade to the worst. */
const VERDICTS: { from: number; mood: Mood; messages: string[] }[] = [
  { from: 90, mood: 'star', messages: ['¡Llamen a la disquera!', '¡Autógrafos, por favor!', '¡Se cae el estadio!'] },
  { from: 70, mood: 'happy', messages: ['¡La sala pide otra!', '¡Qué nivel!', '¡Hasta los vecinos aplauden!'] },
  { from: 45, mood: 'wink', messages: ['La ducha te extraña', 'Más ganas que notas', '¡A un paso de la fama!'] },
  { from: 0, mood: 'dizzy', messages: ['¿Era esa canción?', 'Los perros te hacen coro', 'Valor no te falta'] },
];
const UNHEARD: Verdict = { mood: 'asleep', message: 'Kory se durmió esperando tu voz' };

/** The score picks the message, so every screen shows the same one. */
export function verdictOf({ grade, score }: { grade: number | null; score: number }): Verdict {
  if (grade === null) return UNHEARD;
  const { mood, messages } = VERDICTS.find(({ from }) => grade >= from)!;
  return { mood, message: messages[score % messages.length] };
}
