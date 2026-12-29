/**
 * What a bot's rating means in plain words. Ratings come from `bots.json` at the
 * root of the repository, through the WASM module; docs/calibration.md says how
 * they were measured. They are approximate, and each rule set has its own.
 */
import { ruleSet } from '@/lib/engine';
import type { StrategyInfo } from '@/types';

export const LEVELS = [
  { name: 'Beginner', from: -Infinity },
  { name: 'Easy', from: 1400 },
  { name: 'Medium', from: 1540 },
  { name: 'Hard', from: 1620 },
  { name: 'Expert', from: 1650 },
] as const;

export type Level = (typeof LEVELS)[number]['name'];

/** Greedy sits at 1500 under both rule sets, and ratings say how others compare. */
const ANCHOR = 1500;
/** Display points per unit of the rating model's logistic curve. */
const SCALE = (40 * Math.SQRT2 * 25) / 6;

/** Bots that win under 1% of games have no rating: nothing is easier to beat. */
export function levelOf(rating: number | null): Level {
  return LEVELS.findLast((l) => (rating ?? -Infinity) >= l.from)!.name;
}

/** Chance of finishing a game ahead of Greedy. */
export function aheadOfGreedy(rating: number): number {
  return 1 / (1 + Math.exp((ANCHOR - rating) / SCALE));
}

const infosOf = (bot: string, rules: string | string[]) =>
  [rules].flat().flatMap((id) => ruleSet(id).strategies.find((s) => s.name === bot) ?? []);

/** "Hard", or "Hard or Medium" across several rule sets. Short enough for a closed picker. */
export const level = (bot: string, rules: string | string[]): string =>
  [...new Set(infosOf(bot, rules).map((s) => levelOf(s.rating)))].join(' or ');

/** "Hard, about 1640", or the levels alone when the bot plays under several rule sets. */
export function skill(bot: string, rules: string | string[]): string {
  const infos = infosOf(bot, rules);
  if (infos.length === 1) {
    const { rating } = infos[0];
    return `${levelOf(rating)}, ${rating === null ? 'not rated' : `about ${rating}`}`;
  }
  return level(bot, rules);
}

/** What one rating cannot say. See the table sizes in docs/calibration.md. */
export const caveat = (bot: string): string | null =>
  bot === 'Purist' ? 'Much stronger with two or three players.' : null;

/** Bots under their level, weakest first, for a picker. */
export function byLevel(bots: StrategyInfo[], rules: string | string[]): [string, StrategyInfo[]][] {
  const strength = (s: StrategyInfo) => infosOf(s.name, rules).reduce((sum, info) => sum + (info.rating ?? 0), 0);
  const groups = new Map<string, StrategyInfo[]>();
  for (const bot of [...bots].sort((a, b) => strength(a) - strength(b))) {
    const name = level(bot.name, rules);
    groups.set(name, [...(groups.get(name) ?? []), bot]);
  }
  return [...groups];
}

/** What to expect from a bot, as a share of games out of ten. */
export function compared({ name, rating }: StrategyInfo): string {
  if (rating === null) return 'Wins fewer than 1 game in 100, too few to rate.';
  if (name === 'Greedy') return 'The yardstick: the other ratings are set against it.';
  return `Finishes ahead of Greedy in about ${Math.round(aheadOfGreedy(rating) * 100)} of 100 games.`;
}
