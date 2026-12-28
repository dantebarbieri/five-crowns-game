import { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { PlayingCard } from '@/components/cards/playing-card';
import { Button } from '@/components/ui/button';
import { cardName, meldName, rankName } from '@/lib/cards';
import { evaluateGroups } from '@/lib/engine';
import { cn } from '@/lib/utils';
import type { CardCode, Meld } from '@/types';

/** What each wild in a meld is standing in for. */
function standIns(meld: Meld, wildRank: number): string[] {
  return meld.cards.flatMap((card, i) => {
    const wild = card === 'Joker' || cardName(card, wildRank).endsWith('wild');
    if (!wild) return [];
    const role =
      meld.kind.type === 'run'
        ? `the ${rankName(meld.kind.start + i)} of ${meld.kind.suit}`
        : `${meld.kind.rank === 8 ? 'an' : 'a'} ${rankName(meld.kind.rank)}`;
    const name = card === 'Joker' ? 'The joker' : `The ${cardName(card)}`;
    return cardName(card) === role.replace('the ', '') ? [] : [`${name} stands in for ${role}.`];
  });
}

/** Tap cards into a meld. The engine judges it. */
export function MeldBuilder({
  tray,
  wildRank,
  goal,
  success,
}: {
  tray: CardCode[];
  wildRank: number;
  goal: 'book' | 'run';
  success: string;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const cards = picked.map((i) => tray[i]);
  const meld = cards.length >= 3 ? evaluateGroups([], [cards], wildRank).melds[0] : null;
  const done = meld?.kind.type === goal;
  const shown = meld ? meld.cards : cards;
  const toggle = (i: number) => setPicked((now) => (now.includes(i) ? now.filter((n) => n !== i) : [...now, i]));

  const message = done
    ? success
    : meld
      ? `That is a ${meld.kind.type}, which is a real meld. Now try for a ${goal}.`
      : cards.length < 3
        ? `Tap cards to build a ${goal}. A meld needs at least three.`
        : 'That is not a meld. Tap a card again to take it out.';

  return (
    <div className="space-y-4 rounded-xl bg-felt p-3 text-felt-foreground sm:p-5">
      <div
        className={cn(
          'flex min-h-[118px] flex-wrap items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-felt-muted/50 p-2',
          done && 'border-solid border-[#f0bd4e] bg-black/20',
        )}
        role="group"
        aria-label={`Your ${goal}`}
      >
        {shown.length === 0 && <p className="text-sm text-felt-muted">Your {goal} goes here</p>}
        {shown.map((card, i) => (
          <PlayingCard
            key={`${card}-${i}`}
            card={card}
            wildRank={wildRank}
            width={66}
            play={done ? 'played' : undefined}
          />
        ))}
      </div>
      <div aria-live="polite" className="min-h-12 text-center text-sm">
        <p className={cn('inline-flex items-center gap-1.5', done && 'font-semibold')}>
          {done && <Check aria-hidden className="size-4 text-[#f0bd4e]" />}
          {done && meld ? `${meldName(meld)}. ${message}` : message}
        </p>
        {done && meld && standIns(meld, wildRank).map((line) => <p key={line}>{line}</p>)}
      </div>
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Cards to choose from">
        {tray.map((card, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={picked.includes(i)}
            aria-label={cardName(card, wildRank)}
            onClick={() => toggle(i)}
            className="cursor-pointer rounded-md outline-none focus-visible:ring-4 focus-visible:ring-[#9fd8ff]"
          >
            <PlayingCard card={card} wildRank={wildRank} width={58} selected={picked.includes(i)} decorative />
          </button>
        ))}
      </div>
      {picked.length > 0 && (
        <div className="text-center">
          <Button size="sm" variant="secondary" onClick={() => setPicked([])}>
            <RotateCcw aria-hidden /> Start over
          </Button>
        </div>
      )}
    </div>
  );
}
