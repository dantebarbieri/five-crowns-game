import { aheadOfGreedy, byLevel, LEVELS } from '@/lib/ratings';
import type { StrategyInfo } from '@/types';

const share = (rating: number) => Math.round(aheadOfGreedy(rating) * 100);

/** Choices for a picker. The level is the heading, so a closed picker shows only the name. */
export const BotOptions = ({ bots, rules }: { bots: StrategyInfo[]; rules: string | string[] }) =>
  byLevel(bots, rules).map(([level, group]) => (
    <optgroup key={level} label={level}>
      {group.map((s) => (
        <option key={s.name}>{s.name}</option>
      ))}
    </optgroup>
  ));

/** What the difficulty labels stand for, folded away until someone asks. */
export function Levels() {
  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer underline touch:py-3 underline-offset-4">What the levels mean</summary>
      <div className="mt-2 max-w-prose space-y-2 text-muted-foreground">
        <p>
          Levels say how often a bot finishes ahead of Greedy, which always keeps the lowest score it can and never
          plans.
        </p>
        <ul className="list-disc pl-5">
          {LEVELS.map(({ name, from }, i) => {
            const next = LEVELS[i + 1];
            return (
              <li key={name}>
                {name}:{' '}
                {!Number.isFinite(from)
                  ? `fewer than ${share(next.from)} games in 100`
                  : next
                    ? `${share(from)} to ${share(next.from)} in 100`
                    : `more than ${share(from)} in 100`}
              </li>
            );
          })}
        </ul>
        <p>
          Ratings are approximate. They come from bots playing one another at tables of two to seven, separately for
          each rule set, and a 100-point gap means finishing ahead about 60 times in 100. Bots were never measured
          against people.
        </p>
      </div>
    </details>
  );
}
