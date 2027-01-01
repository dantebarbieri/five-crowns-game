import { Crown } from 'lucide-react';
import { MeldCards } from '@/components/cards/table-view';
import { PlayingCard } from '@/components/cards/playing-card';
import { meldName, rankLabel } from '@/lib/cards';
import { cn } from '@/lib/utils';
import type { GameView, PlayerResult } from '@/types';
import { BotBadge, type SeatBot } from './bot-badge';

function listNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function ScoredHand({ result, wildRank }: { result: PlayerResult; wildRank: number }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      {result.melds.map((meld, i) => (
        <figure key={i}>
          <MeldCards cards={meld.cards} wildRank={wildRank} width={40} />
          <figcaption className="font-display mt-0.5 text-sm text-felt-muted">{meldName(meld)}</figcaption>
        </figure>
      ))}
      {result.leftover.length > 0 && (
        <figure>
          <div className="flex flex-wrap gap-1 rounded-md outline-2 outline-offset-2 outline-dashed outline-[#e8a196]">
            {result.leftover.map((card, i) => (
              <PlayingCard key={i} card={card} wildRank={wildRank} width={36} />
            ))}
          </div>
          <figcaption className="font-display mt-1 text-sm text-felt-muted">Left over</figcaption>
        </figure>
      )}
    </div>
  );
}

/** Everyone's hand from the round just scored. */
export function RoundResults({ view, bots = [] }: { view: GameView; bots?: (SeatBot | null)[] }) {
  if (!view.results) return null;
  const order = view.results
    .map((result, player) => ({ result, player }))
    .sort((a, b) => a.result.points - b.result.points);
  return (
    <div className="space-y-3 text-felt-foreground">
      <h2 className="font-display text-2xl font-bold outline-none" tabIndex={-1} data-focus-home>
        {view.phase === 'game_over'
          ? `${listNames(view.winners.map((w) => view.player_names[w]))} ${view.winners.length > 1 ? 'share the win' : 'wins'}`
          : `Round ${view.round + 1} is over`}
      </h2>
      <p className="text-sm">
        {view.went_out === null
          ? 'Nobody went out within 100 laps, so everyone took a last turn.'
          : `${view.player_names[view.went_out]} went out. Cards left over count against you.`}
      </p>
      <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {order.map(({ result, player }) => {
          const name = view.player_names[player];
          const bot = bots[player];
          return (
            <li key={player} className="rounded-lg bg-black/15 p-2.5">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="min-w-0 font-semibold wrap-anywhere">{name}</p>
                  {bot && <BotBadge name={name} bot={bot} rules={view.rules} you={player === view.viewer} />}
                </div>
                <p className="font-display shrink-0 text-lg leading-5 font-bold">
                  {result.points === 0 ? '0 points' : `+${result.points} points`}
                </p>
              </div>
              <ScoredHand result={result} wildRank={view.wild_rank} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Points per round and running totals. Lowest total wins. */
export function ScoreSheet({
  view,
}: {
  view: Pick<GameView, 'player_names' | 'totals' | 'round_points' | 'round_went_out'>;
}) {
  const best = Math.min(...view.totals);
  const dot = <span aria-hidden className="mr-1 inline-block size-1.5 rounded-full bg-current align-middle" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed text-sm tabular-nums">
        <caption className="sr-only">Points by round. The lowest total wins.</caption>
        <thead>
          <tr className="border-b text-left">
            <th scope="col" className="w-11 py-1.5 align-bottom font-medium sm:w-14">
              Wild
            </th>
            {view.player_names.map((name, i) => (
              <th
                key={i}
                scope="col"
                className="font-display px-0.5 py-1.5 text-right align-bottom leading-4 font-medium wrap-anywhere sm:px-2"
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.round_points.map((points, round) => (
            <tr key={round} className="border-b border-border/60">
              <th scope="row" className="py-1 pr-3 text-left font-normal">
                {rankLabel(round + 3)}
              </th>
              {points.map((p, i) => (
                <td key={i} className={cn('px-0.5 py-1 text-right sm:px-2', p === 0 && 'font-semibold text-primary')}>
                  {view.round_went_out?.[round] === i && (
                    <>
                      {dot}
                      <span className="sr-only">Went out, </span>
                    </>
                  )}
                  {p}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" className="py-1.5 text-left">
              Total
            </th>
            {view.totals.map((total, i) => (
              <td key={i} className="px-0.5 py-1.5 text-right align-bottom sm:px-2">
                {total === best && view.round_points.length > 0 && (
                  <Crown aria-label="Lowest" className="ml-auto block size-3.5 text-primary" />
                )}
                {total}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      {view.round_went_out?.some((player) => player !== null) && (
        <p aria-hidden className="mt-1.5 text-xs text-muted-foreground">
          <span className="text-primary">{dot}</span>Went out first
        </p>
      )}
    </div>
  );
}
