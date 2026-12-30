import { wasHeard, type Performance } from './scoring';

export type Award = { title: string; detail: string };

const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} segundos`;
const longestNote = ({ hits }: Performance) =>
  Math.max(0, ...[...hits.values()].flatMap((segments) => segments.map(([from, to]) => to - from)));

/** `measure` says how much someone deserves it: 1 is the minimum to win. */
const AWARDS: { title: string; measure(performance: Performance): number; detail(performance: Performance): string }[] = [
  {
    title: 'Afinación de oro',
    // No deviation means the song had no pitched notes
    measure: ({ stats }) => (stats.hits > 100 && stats.deviation > 0 ? 0.45 / Math.max(0.1, stats.deviation / stats.hits) : 0),
    detail: () => 'La voz más cerca de cada nota',
  },
  {
    title: 'Racha imparable',
    measure: ({ stats }) => stats.bestStreak / 6,
    detail: ({ stats }) => `${stats.bestStreak} frases seguidas sin fallar`,
  },
  {
    title: 'Pulmones de acero',
    measure: (performance) => longestNote(performance) / 1500,
    detail: (performance) => `Una nota de ${seconds(longestNote(performance))}`,
  },
  {
    title: 'Cazador de oro',
    measure: ({ stats }) => stats.goldenMs / 2000,
    detail: ({ stats }) => `${seconds(stats.goldenMs)} sobre notas doradas`,
  },
  {
    title: 'Remontada épica',
    measure: ({ stats }) => stats.comebacks / 3,
    detail: ({ stats }) => `${stats.comebacks} frases recortando distancia`,
  },
  {
    title: 'A todo poder',
    measure: ({ stats }) => stats.powers / 2,
    detail: ({ stats }) => `Usó el poder ${stats.powers} veces`,
  },
  {
    title: 'Versión libre',
    measure: ({ stats }) => (stats.hits + stats.strays > 100 ? stats.strays / (stats.hits + stats.strays) / 0.5 : 0),
    detail: () => 'Inventó su propia melodía',
  },
];
const CONSOLATION: Award = { title: 'Alma de la fiesta', detail: 'Sin esa voz no es lo mismo' };
const UNHEARD: Award = { title: 'Casi no se te oyó', detail: 'Acerca el teléfono o prueba el micrófono' };

/** A different award for each person. Only whoever was truly the best at something wins its award. */
export function giveAwards(performances: Performance[]): Award[] {
  const candidates = AWARDS.flatMap((award) => {
    const merits = performances.map(award.measure);
    const best = Math.max(...merits);
    return best >= 1 ? [{ award, merit: best, winner: merits.indexOf(best) }] : [];
  }).sort((a, b) => b.merit - a.merit);

  const given = performances.map((performance): Award => (wasHeard(performance) ? CONSOLATION : UNHEARD));
  for (const { award, winner } of candidates) {
    if (given[winner] === CONSOLATION) given[winner] = { title: award.title, detail: award.detail(performances[winner]) };
  }
  return given;
}
