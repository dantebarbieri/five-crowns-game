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
import { compare, Filters, Mark, type Focus, type Grade } from './insights';

const basis = {
  draw: 'after the best discard, averaging unseen copies for the deck',
  next: 'after one more random draw and the best discard',
  finish: 'left now, with a chance to go out immediately',
  pass: 'left now. Going out would lock in zero and give everyone else just one more turn',
  now: 'left now after the best layout',
  score: 'on the last turn, counting the melds actually laid down against the best layout',
};

function Summary({ review, jump }: { review: Review; jump?: (index: number, moves: Review['moves'], filter: Grade | null) => void }) {
  const { moves, draws, luck, estimate } = review;
  const [filter, setFilter] = useState<Grade | null>(null);
  const shown = filter ? moves.filter(m => m.grade === filter) : moves;
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-lg bg-muted p-3">
        <p className="font-semibold">
          {moves.length} decisions · {moves.filter((m) => ['Best', 'Great', 'Brilliant', 'Close'].includes(m.grade)).length} best or close
        </p>
        <p>
          {estimate
            ? `About ${estimate.rating} Elo this game (rough range ${estimate.lower} to ${estimate.upper})`
            : 'Too little comparable bot data for a reliable Elo estimate.'}
        </p>
      </div>
      <p>
        <strong>Deck luck:</strong>{' '}
        {draws
          ? `Across ${draws} deck draws, the cards left ${Math.abs(luck).toFixed(1)} ${luck >= 0 ? 'fewer' : 'more'} points than expected with the best discard each time.`
          : 'No deck draws.'}
      </p>
      <Filters moves={moves} active={filter} select={setFilter} />
      {filter && <Button variant="outline" onClick={() => setFilter(null)}>Show all decisions</Button>}
      <details>
        <summary className="cursor-pointer py-2">How to read this review</summary>
        <p>Best saves points. Great saves at least five. Brilliant gives up points now but saves at least three on the next-draw forecast. A gap through 0.05 is Close. Missing three points is a Mistake and ten is a Blunder. Smaller misses are Inaccuracies. Missed exit means you could go out for zero.</p>
        <p>The rough range covers about 90% of held-out bot games. Human play may differ. Official ratings are unchanged. Deck luck excludes deals.</p>
        <p>
          Lower is better. Estimates use only what this seat could see. They assume unseen copies are equally likely and
          ignore opponents’ plans. Stand-ins and timed moves count for the seat.
        </p>
      </details>
      <ol className="divide-y">
        {shown.map((m) => {
          return (
            <li key={m.index} className="space-y-1 py-3">
              <p className="font-semibold">
                <Mark grade={m.grade} /> · Round {m.round}
              </p>
              <details><summary className="cursor-pointer py-1">{m.played}</summary>
                <p>{compare(m)}</p><p className="text-muted-foreground">Points {basis[m.kind]}.</p>
              </details>
              {jump && (
                <Button variant="outline" onClick={() => jump(m.index, shown, filter)}>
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
  jump?: (index: number, focus: Focus) => void;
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
            key={seat}
            review={review}
            jump={
              jump &&
              ((index, moves, filter) => {
                setOpen(false);
                jump(index, { seat, moves, filter });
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
