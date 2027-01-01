import { t } from '../shared/language';
import { wasHeard, type Performance } from './scoring';

export type Award = { title: string; detail: string };

const longestNote = ({ hits }: Performance) =>
  Math.max(0, ...[...hits.values()].flatMap((segments) => segments.map(([from, to]) => to - from)));

/** `measure` says how much someone deserves it: 1 is the minimum to win. */
const AWARDS: { measure(performance: Performance): number; write(performance: Performance): Award }[] = [
  {
    // No deviation means the song had no pitched notes
    measure: ({ stats }) => (stats.hits > 100 && stats.deviation > 0 ? 0.45 / Math.max(0.1, stats.deviation / stats.hits) : 0),
    write: () => t().awards.pitch,
  },
  {
    measure: ({ stats }) => stats.bestStreak / 6,
    write: ({ stats }) => t().awards.streak(stats.bestStreak),
  },
  {
    measure: (performance) => longestNote(performance) / 1500,
    write: (performance) => t().awards.longNote(longestNote(performance)),
  },
  {
    measure: ({ stats }) => stats.goldenMs / 2000,
    write: ({ stats }) => t().awards.golden(stats.goldenMs),
  },
  {
    measure: ({ stats }) => stats.entries / 15,
    write: ({ stats }) => t().awards.onTime(stats.entries),
  },
  {
    measure: ({ stats }) => stats.comebacks / 3,
    write: ({ stats }) => t().awards.comeback(stats.comebacks),
  },
  {
    measure: ({ stats }) => stats.powers / 2,
    write: ({ stats }) => t().awards.power(stats.powers),
  },
  {
    measure: ({ stats }) => (stats.hits + stats.strays > 100 ? stats.strays / (stats.hits + stats.strays) / 0.5 : 0),
    write: () => t().awards.freestyle,
  },
];

/** A different award for each person. Only whoever was truly the best at something wins its award. */
export function giveAwards(performances: Performance[]): Award[] {
  const candidates = AWARDS.flatMap((award) => {
    const merits = performances.map(award.measure);
    const best = Math.max(...merits);
    return best >= 1 ? [{ award, merit: best, winner: merits.indexOf(best) }] : [];
  }).sort((a, b) => b.merit - a.merit);

  const { consolation, unheard } = t().awards;
  const given = performances.map((performance): Award => (wasHeard(performance) ? consolation : unheard));
  for (const { award, winner } of candidates) {
    if (given[winner] === consolation) given[winner] = award.write(performances[winner]);
  }
  return given;
}
