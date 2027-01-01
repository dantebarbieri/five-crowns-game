import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/field';
import { reviewGame } from '@/lib/engine';
import type { Review } from '@/types';

const basis = {
  draw: 'after the best discard, averaging unseen copies for the deck',
  next: 'after one more random draw and the best discard',
  finish: 'left now, with a chance to go out immediately',
  pass: 'left now. Going out would lock in zero and give everyone else just one more turn',
  now: 'left now after the best layout',
  score: 'on the last turn, counting the melds actually laid down against the best layout',
};

function Summary({ review, jump }: { review: Review; jump?: (index: number) => void }) {
  const { moves, draws, luck, estimate } = review;
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-lg bg-muted p-3">
        <p className="font-semibold">
          {moves.length} decisions · {moves.filter((m) => m.cost <= m.other_cost + 0.05).length} best or tied
        </p>
        <p>
          {estimate
            ? `About ${estimate.rating} Elo this game (rough range ${estimate.lower} to ${estimate.upper})`
            : 'Too little comparable bot data for a reliable Elo estimate.'}
        </p>
        <p>
          Compared with rated bots under these rules. The range covers about 90% of held-out bot games. Human play may
          differ. Official ratings are unchanged.
        </p>
      </div>
      <p>
        <strong>Deck luck:</strong>{' '}
        {draws
          ? `Across ${draws} deck draws, the cards left ${Math.abs(luck).toFixed(1)} ${luck >= 0 ? 'fewer' : 'more'} points than expected with the best discard each time.`
          : 'No deck draws.'}{' '}
        This measures draws only, separate from choices and the initial deals.
      </p>
      <p>
        Lower is better. Estimates use only what this seat could see. They assume unseen copies are equally likely and
        ignore opponents’ plans. Stand-ins and timed moves count for the seat.
      </p>
      <ol className="divide-y">
        {moves.map((m) => {
          const difference = m.cost - m.other_cost;
          const verdict =
            m.kind === 'pass'
              ? 'Could go out'
              : Math.abs(difference) <= 0.05
                ? 'Close call'
                : difference < 0
                  ? 'Good choice'
                  : 'Worth another look';
          return (
            <li key={m.index} className="space-y-1 py-3">
              <p className="font-semibold">
                Round {m.round} · Move {m.index + 1} · {verdict}
              </p>
              <p>
                {m.played}: {m.cost.toFixed(1)} points. Alternative: {m.alternative} ({m.other_cost.toFixed(1)}).
              </p>
              <p className="text-muted-foreground">Points {basis[m.kind]}.</p>
              {jump && (
                <Button variant="outline" onClick={() => jump(m.index)}>
                  See move {m.index + 1}
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface Props {
  names: string[];
  source: Review | string | (() => string);
  onOpen?: () => void;
  initial?: number;
  jump?: (index: number, seat: number) => void;
}

export function GameReview({ names, source, initial = 0, jump, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const [seat, setSeat] = useState(initial);
  const review = useMemo(() => {
    if (!open) return null;
    try {
      if (typeof source === 'object') return source;
      return reviewGame(typeof source === 'function' ? source() : source, seat);
    } catch {
      return null;
    }
  }, [open, seat, source]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          onOpen?.();
          setSeat(initial);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg" variant="secondary">
          Review moves
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Game review</DialogTitle>
          <DialogDescription>Choices and luck for {names[seat]}</DialogDescription>
        </DialogHeader>
        {typeof source !== 'object' && (
          <NativeSelect aria-label="Review player" value={seat} onChange={(e) => setSeat(Number(e.target.value))}>
            {names.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </NativeSelect>
        )}
        {review ? (
          <Summary
            review={review}
            jump={
              jump &&
              ((index) => {
                setOpen(false);
                jump(index, seat);
              })
            }
          />
        ) : (
          <p>Review unavailable for this game.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
