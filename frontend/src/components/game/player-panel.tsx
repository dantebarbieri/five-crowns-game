import { useState, type ReactNode } from 'react';
import { ArrowDownUp, Group, Sparkles, Ungroup } from 'lucide-react';
import { HandView } from '@/components/cards/hand-view';
import { CardChip, MeldCards } from '@/components/cards/table-view';
import { SuitIcon } from '@/components/cards/suits';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cardName, meldName, rankLabel, parseCard, type SortOrder } from '@/lib/cards';
import { bestLayout, bestTurn, cardPoints, evaluateGroups } from '@/lib/engine';
import {
  allCards,
  applyLayout,
  groupCards,
  LOOSE,
  removeCard,
  sortLoose,
  splitHand,
  ungroupCards,
  type Hand,
} from '@/lib/hand';
import { isShared } from '@/lib/table';
import { cn } from '@/lib/utils';
import type { BestTurn, CardCode, GameView, Layout, PlayerAction } from '@/types';
import type { TableSize } from '@/lib/table-size';
import type { useHand } from './use-hand';

export function LayoutPreview({ layout, wildRank }: { layout: Layout; wildRank: number }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-3">
      {layout.melds.map((meld, i) => (
        <figure key={i}>
          <MeldCards cards={meld.cards} wildRank={wildRank} width={44} />
          <figcaption className="font-display mt-1 text-sm text-muted-foreground">{meldName(meld)}</figcaption>
        </figure>
      ))}
      {layout.leftover.length > 0 && (
        <figure>
          <MeldCards cards={layout.leftover} wildRank={wildRank} width={44} />
          <figcaption className="font-display mt-1 text-sm text-muted-foreground">
            Left over, {layout.points} points
          </figcaption>
        </figure>
      )}
    </div>
  );
}

function ShortCard({ card }: { card: CardCode }) {
  const face = parseCard(card);
  if (!face) return 'Joker';
  return (
    <span className="inline-flex items-center gap-0.5">
      {rankLabel(face.rank)}
      <SuitIcon suit={face.suit} className="block! size-4" />
    </span>
  );
}

type Ask =
  | { kind: 'go_out'; best: BestTurn }
  | { kind: 'better'; best: BestTurn; mine: PlayerAction; points: number }
  | { kind: 'broken'; mine: PlayerAction; points: number };

export interface PlayerPanelProps {
  view: GameView;
  state: ReturnType<typeof useHand>;
  hints: boolean;
  /** Perform a move. `key` is the discarded card, for its animation. */
  onAct: (action: PlayerAction, key?: string) => void;
  origin: () => DOMRect | null;
  dealt: boolean;
  travelMs: number;
  pictureMs: number;
  drawnKey: string | null;
  /** Replaces the usual status line, in lessons. */
  coach?: ReactNode;
  size: TableSize;
  /** A bot plays this hand. */
  watching?: boolean;
}

/** The viewer's hand with everything they can do with it. */
export function PlayerPanel({
  view,
  state,
  hints,
  onAct,
  origin,
  dealt,
  travelMs,
  pictureMs,
  drawnKey,
  coach,
  size,
  watching,
}: PlayerPanelProps) {
  const { hand, setHand, selected, setSelected, toggle } = state;
  const [order, setOrder] = useState<SortOrder>('rank');
  const [ask, setAsk] = useState<Ask | null>(null);
  const wild = view.wild_rank;
  const cards = allCards(hand);
  const mine = !watching && view.current_player === view.viewer;
  const discarding = mine && view.phase === 'discard';
  const laid = view.laid.find((l) => l.player === view.viewer);

  const only = selected.size === 1 ? [...selected][0] : null;
  const loose = hand.find((g) => g.id === LOOSE)?.cards ?? [];
  // With every card grouped, going out needs one group that can spare a card.
  const spare = (() => {
    if (!discarding || only || loose.length > 0) return null;
    const fits = cards.filter(({ key }) => {
      const { groups } = splitHand(removeCard(hand, key));
      return evaluateGroups([], groups, wild).melds.every((m) => m !== null);
    });
    const worth = (c: { card: CardCode }) => cardPoints(c.card, wild);
    return fits.length > 0 ? fits.reduce((a, b) => (worth(b) < worth(a) ? b : a)).key : null;
  })();
  const discardKey = only ?? (loose.length === 1 ? loose[0].key : spare);
  const discard = cards.find((c) => c.key === discardKey)?.card ?? null;

  // What laying down the player's own groups would come to.
  const plan = (() => {
    if (!discarding || !discardKey || !discard) return null;
    const { loose: rest, groups } = splitHand(removeCard(hand, discardKey));
    const result = evaluateGroups(rest, groups, wild);
    const melds = groups.filter((_, i) => result.melds[i]);
    return { melds, points: result.points, broken: result.melds.some((m) => m === null) };
  })();
  const ready = !view.final_turn && plan?.points === 0;
  const offer = discarding && !ready && hints && view.can_go_out === true;

  const apply = (next: Hand, select: string[] = []) => {
    setHand(next);
    setSelected(new Set(select));
  };
  const act = (action: PlayerAction, key?: string) => {
    setAsk(null);
    setSelected(new Set());
    onAct(action, key);
  };
  const keyOf = (card: CardCode) => cards.find((c) => c.card === card)?.key;
  const playBest = (best: BestTurn) => {
    const melds = best.layout.melds.map((m) => m.cards);
    act({ type: view.final_turn ? 'lay_down' : 'go_out', discard: best.discard, melds }, keyOf(best.discard));
  };

  const suggest = () => {
    const codes = cards.map((c) => c.card);
    const best = discarding ? bestTurn(codes, wild) : null;
    if (!best) return apply(applyLayout(hand, bestLayout(codes, wild)));
    const layout = { ...best.layout, leftover: [...best.layout.leftover, best.discard] };
    const next = applyLayout(hand, layout);
    apply(next, [next.at(-1)!.cards.at(-1)!.key]);
  };

  const layDown = () => {
    if (!plan || !discard) return;
    const action: PlayerAction = { type: 'lay_down', discard, melds: plan.melds };
    const best = hints
      ? bestTurn(
          cards.map((c) => c.card),
          wild,
        )
      : null;
    if (best && best.layout.points < plan.points) {
      setAsk({ kind: 'better', best, mine: action, points: plan.points });
    } else if (plan.broken) {
      setAsk({ kind: 'broken', mine: action, points: plan.points });
    } else {
      act(action, discardKey!);
    }
  };

  const grouped = selected.size > 0 && [...selected].every((k) => !loose.some((c) => c.key === k));
  const status = (() => {
    if (laid) return 'Your hand is down. Waiting for the others.';
    if (watching) return 'A bot is playing this hand.';
    if (!mine) return `${view.player_names[view.current_player]} is playing.`;
    if (view.phase === 'draw') {
      const from = isShared(view)
        ? 'the deck or the discard pile'
        : view.drawable_piles.length > 0
          ? 'the deck or any outlined pile'
          : 'the deck; there are no discards yet';
      return `${view.final_turn ? 'Your last turn' : 'Your turn'}: draw from ${from}.`;
    }
    if (view.final_turn) {
      return only === null && discardKey === null
        ? 'Last turn: group your melds, then pick a discard.'
        : `Last turn: ${plan?.points ?? 0} points left with these melds.`;
    }
    if (ready && discard && discardKey === spare) {
      return `Every card is in a meld. Going out discards the ${cardName(discard, wild)}; tap another to change that.`;
    }
    if (ready) return 'Every other card is in a meld. You can go out.';
    if (offer) return 'Your hand can go out.';
    return only ? 'Discard it, or keep choosing.' : 'Tap the card you want to discard.';
  })();

  return (
    <div className={size.side ? 'contents' : 'space-y-1'}>
      <div
        className={cn(
          size.side ? 'col-start-2 row-start-2 flex flex-col justify-between gap-1 self-stretch' : 'space-y-1',
          size.side && !laid && 'row-span-2',
        )}
      >
        <div
          data-part="status"
          className={cn(
            // As high as its button, so that the hand stays put when that comes and goes.
            'flex min-h-11 items-center justify-center gap-3 rounded-lg px-2 text-center text-sm text-felt-foreground',
            mine && 'bg-black/25 font-semibold',
          )}
        >
          <p
            aria-live="polite"
            className="outline-none"
            tabIndex={laid ? -1 : undefined}
            data-focus-home={laid ? '' : undefined}
          >
            {coach ?? status}
          </p>
          {offer && (
            <Button
              size="sm"
              className="bg-[#f0bd4e] text-[#3a2500] hover:bg-[#f7cd6d]"
              onClick={() => {
                const best = bestTurn(
                  cards.map((c) => c.card),
                  wild,
                );
                if (best) setAsk({ kind: 'go_out', best });
              }}
            >
              Go out
            </Button>
          )}
        </div>
        {!laid && (
          <HandView
            hand={hand}
            wildRank={wild}
            selected={selected}
            onSelect={toggle}
            onChange={setHand}
            drawnKey={drawnKey}
            origin={origin}
            dealt={dealt}
            travelMs={travelMs}
            pictureMs={pictureMs}
            maxCardWidth={size.hand}
            maxHeight={size.handHeight}
          />
        )}
      </div>
      {!laid && (
        <div
          data-part={size.side ? 'beside' : 'buttons'}
          className={cn(
            'flex-wrap items-center gap-1.5 *:px-2! max-[440px]:[&_svg]:hidden max-[374px]:gap-1 max-[374px]:*:px-1.5! max-[374px]:*:text-sm',
            size.side
              ? 'col-start-1 row-start-3 grid grid-cols-2 gap-1 self-end'
              : 'flex pt-0.5 sm:justify-center sm:gap-2 sm:*:px-4!',
          )}
        >
          <Button
            size="lg"
            variant="secondary"
            aria-label={`Sort by ${order === 'rank' ? 'suit' : 'rank'}`}
            onClick={() => {
              const next = order === 'rank' ? 'suit' : 'rank';
              setOrder(next);
              apply(sortLoose(hand, next, wild));
            }}
          >
            <ArrowDownUp aria-hidden /> {order === 'rank' ? 'Suit' : 'Rank'}
          </Button>
          {hints && (
            <Button size="lg" variant="secondary" aria-label="Suggest melds" onClick={suggest}>
              <Sparkles aria-hidden /> Melds
            </Button>
          )}
          <Button
            size="lg"
            variant="secondary"
            disabled={!grouped && selected.size < 3}
            onClick={() => apply(grouped ? ungroupCards(hand, selected) : groupCards(hand, selected))}
          >
            {grouped ? <Ungroup aria-hidden /> : <Group aria-hidden />} {grouped ? 'Ungroup' : 'Group'}
          </Button>
          {discarding && !view.final_turn && !ready && (
            <Button
              size="lg"
              variant="secondary"
              className="bg-[#fffdf6] font-semibold in-data-[part=buttons]:max-sm:ml-auto whitespace-nowrap text-[#1d2623] hover:bg-white"
              disabled={only === null}
              aria-label={discard && only ? `Discard the ${cardName(discard, wild)}` : 'Discard'}
              onClick={() => discard && act({ type: 'discard', card: discard }, discardKey!)}
            >
              Discard {only && discard && <ShortCard card={discard} />}
            </Button>
          )}
          {ready && plan && discard && (
            <Button
              size="lg"
              className="bg-[#f0bd4e] font-semibold in-data-[part=buttons]:max-sm:ml-auto text-[#3a2500] hover:bg-[#f7cd6d]"
              onClick={() => act({ type: 'go_out', discard, melds: plan.melds }, discardKey!)}
            >
              Go out
            </Button>
          )}
          {discarding && view.final_turn && (
            <Button
              size="lg"
              className="bg-[#f0bd4e] font-semibold in-data-[part=buttons]:max-sm:ml-auto text-[#3a2500] hover:bg-[#f7cd6d]"
              disabled={!plan}
              onClick={layDown}
            >
              Lay down
            </Button>
          )}
        </div>
      )}

      <Dialog open={ask !== null} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent>
          {ask?.kind === 'go_out' && (
            <>
              <DialogHeader>
                <DialogTitle>Go out now?</DialogTitle>
                <DialogDescription>Everyone else gets one more turn. You score nothing this round.</DialogDescription>
              </DialogHeader>
              <LayoutPreview layout={ask.best.layout} wildRank={wild} />
              <p className="text-sm">
                Discard: <CardChip card={ask.best.discard} wildRank={wild} />
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAsk(null)}>
                  Not yet
                </Button>
                <Button onClick={() => playBest(ask.best)}>Go out</Button>
              </DialogFooter>
            </>
          )}
          {ask?.kind === 'better' && (
            <>
              <DialogHeader>
                <DialogTitle>You can do better than {ask.points} points</DialogTitle>
                <DialogDescription>
                  These melds leave {ask.best.layout.points} points. Your arrangement leaves {ask.points}.
                </DialogDescription>
              </DialogHeader>
              <LayoutPreview layout={ask.best.layout} wildRank={wild} />
              <p className="text-sm">
                Discard: <CardChip card={ask.best.discard} wildRank={wild} />
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={() => act(ask.mine, discardKey ?? undefined)}>
                  Keep mine
                </Button>
                <Button onClick={() => playBest(ask.best)}>Use these melds</Button>
              </DialogFooter>
            </>
          )}
          {ask?.kind === 'broken' && (
            <>
              <DialogHeader>
                <DialogTitle>One of your groups is not a meld</DialogTitle>
                <DialogDescription>
                  Its cards will count as left over, so you score {ask.points} points this round.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAsk(null)}>
                  Go back
                </Button>
                <Button onClick={() => act(ask.mine, discardKey ?? undefined)}>Lay down anyway</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
