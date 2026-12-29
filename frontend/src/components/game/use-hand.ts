import { useCallback, useMemo, useRef, useState } from 'react';
import { evaluateGroups } from '@/lib/engine';
import {
  allCards,
  handFromArrangement,
  handFromCards,
  labelGroups,
  sortLoose,
  splitHand,
  updateHand,
  type Hand,
} from '@/lib/hand';
import type { Arrangement, CardCode } from '@/types';

/** Somewhere that remembers an arrangement when this screen is gone. */
export interface KeepHand {
  saved?: Arrangement;
  save: (arrangement: Arrangement) => void;
}

/**
 * A player's arrangement of their hand. Kept per player and round, so a hot-seat
 * player finds their cards the way they left them.
 */
export function useHand(owner: string, cards: CardCode[] | null, wildRank: number, keep?: KeepHand) {
  const save = keep?.save;
  const store = useRef(new Map<string, Hand>());
  const [, redraw] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const hand = useMemo(() => {
    if (!cards) return handFromCards([]);
    const old = store.current.get(owner) ?? (keep?.saved && handFromArrangement(keep.saved));
    const next = old ? updateHand(old, cards) : sortLoose(handFromCards(cards), 'rank', wildRank);
    store.current.set(owner, next);
    return next;
    // The parent parses a fresh view after every move, so `cards` changes then.
  }, [owner, cards, wildRank, store.current.get(owner)]);

  const setHand = useCallback(
    (next: Hand) => {
      store.current.set(owner, next);
      redraw((n) => n + 1);
      save?.(splitHand(next));
    },
    [owner, save],
  );

  const labeled = useMemo(() => {
    const { groups } = splitHand(hand);
    if (groups.length === 0) return hand;
    return labelGroups(hand, evaluateGroups([], groups, wildRank).melds);
  }, [hand, wildRank]);

  const live = useMemo(() => {
    const keys = new Set(allCards(hand).map((c) => c.key));
    return new Set([...selected].filter((k) => keys.has(k)));
  }, [hand, selected]);

  const toggle = useCallback((key: string) => {
    setSelected((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);

  return { hand: labeled, setHand, selected: live, setSelected, toggle };
}
