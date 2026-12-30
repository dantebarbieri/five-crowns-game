import { useEffect, useState } from 'react';
import { PlayingCard } from '@/components/cards/playing-card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cardName } from '@/lib/cards';
import { prefersReducedMotion } from '@/lib/motion';
import type { GameView, WhatIf } from '@/types';
import { ScoredHand } from './results';

/** Face down first, then long enough for the card to turn over. */
const TURN_AFTER = 500;
const TELL_AFTER = 1100;

const count = (points: number) => `${points} ${points === 1 ? 'point' : 'points'}`;

/** How the hand would have scored, next to how it did. */
export function verdict({ player, points, instead }: WhatIf, wentOut: number | null): string {
  if (!instead) return 'The deck was empty.';
  if (wentOut === player)
    return instead.points === 0
      ? 'You could have gone out with it too.'
      : `You could not have gone out: ${count(instead.points)} left over.`;
  if (instead.points === points) return `Still ${count(points)}.`;
  return `${count(instead.points)} instead of ${points}.`;
}

function Answer({ whatIf, view, instant }: { whatIf: WhatIf; view: GameView; instant: boolean }) {
  const { took, instead } = whatIf;
  const wildRank = view.wild_rank;
  const [stage, setStage] = useState(() => (instant || !instead || prefersReducedMotion() ? 2 : 0));
  useEffect(() => {
    if (stage === 2) return;
    const timers = [setTimeout(() => setStage(1), TURN_AFTER), setTimeout(() => setStage(2), TELL_AFTER)];
    return () => timers.forEach(clearTimeout);
    // Once, when it opens.
  }, []);

  const said = verdict(whatIf, view.went_out);
  return (
    <div className="space-y-3 rounded-lg bg-felt p-3 text-felt-foreground">
      <div className="flex gap-6">
        <figure>
          <PlayingCard card={took} wildRank={wildRank} width={64} />
          <figcaption className="font-display mt-1 text-sm text-felt-muted">You took</figcaption>
        </figure>
        {instead && (
          <figure>
            <PlayingCard
              key={stage > 0 ? 'up' : 'down'}
              card={stage > 0 ? instead.card : null}
              wildRank={wildRank}
              width={64}
              className={stage > 0 && !instant ? 'turned-up' : undefined}
            />
            <figcaption className="font-display mt-1 text-sm text-felt-muted">On the deck</figcaption>
          </figure>
        )}
      </div>
      {/* Keeps its space, so the sheet does not grow. */}
      <div className={stage < 2 ? 'invisible' : undefined}>
        <p className="font-display text-xl leading-6 font-bold">{said}</p>
        {instead ? (
          <>
            <p className="mt-1 mb-2 text-sm">
              Your best hand with it, after discarding the {cardName(instead.discard, wildRank)}:
            </p>
            <ScoredHand result={instead} wildRank={wildRank} />
          </>
        ) : (
          <p className="mt-1 text-sm">
            The discards would have been shuffled first, so nobody can say which card you would have drawn.
          </p>
        )}
      </div>
      <p className="sr-only" role="status">
        {stage === 2 && (instead ? `The ${cardName(instead.card, wildRank)} was on the deck. ${said}` : said)}
      </p>
    </div>
  );
}

/**
 * For people whose last draw of the round came from a discard pile: the card they
 * left on the deck. Shows nothing if there is nobody like that.
 */
export function WhatIfButton({
  view,
  people,
  me,
  instant,
}: {
  view: GameView;
  /** Bots do not wonder. */
  people: number[];
  /** Shown at once. The others wait to be asked for. */
  me?: number;
  instant: boolean;
}) {
  const [asked, setAsked] = useState<number[]>([]);
  const found = (view.what_ifs ?? []).filter(({ player }) => people.includes(player));
  if (found.length === 0) return null;
  const only = found.length === 1;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg" variant="secondary" className="flex-col gap-0 px-4 leading-tight">
          What if?
          <span className="text-xs font-normal">The deck card</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>What if?</DialogTitle>
          <DialogDescription>
            If you had drawn from the deck on your last turn, not from a discard pile.
          </DialogDescription>
        </DialogHeader>
        {found.map((whatIf) => {
          const { player } = whatIf;
          const name = view.player_names[player];
          return (
            <section key={player} aria-label={name} className="min-w-0">
              {(!only || name !== 'You') && <h3 className="mb-2 font-semibold wrap-anywhere">{name}</h3>}
              {only || player === me || asked.includes(player) ? (
                <Answer whatIf={whatIf} view={view} instant={instant} />
              ) : (
                <Button variant="outline" className="w-full" onClick={() => setAsked([...asked, player])}>
                  Turn over the card
                </Button>
              )}
            </section>
          );
        })}
        <p className="text-xs text-muted-foreground">
          This is only about your own hand. The turns after yours might have gone differently too. The scores stay as
          they are.
        </p>
      </DialogContent>
    </Dialog>
  );
}
