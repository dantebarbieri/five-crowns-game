import type { Arrangement, CardCode, Layout, Meld } from '@/types';
import { compareCards, meldName, type SortOrder } from '@/lib/cards';

/** A card in the hand. `key` is local to this screen and tells copies apart. */
export interface HandCard {
  key: string;
  card: CardCode;
}

export interface HandGroup {
  id: string;
  /** Null for the loose cards, which are always the last group. */
  label: string | null;
  cards: HandCard[];
  /** False when the engine does not accept the group as a meld. */
  valid?: boolean;
}

export type Hand = HandGroup[];

export const LOOSE = 'loose';

export const handFromCards = (cards: CardCode[]): Hand => handFromArrangement({ groups: [], loose: cards });

/** Rebuild a hand from what `splitHand` gave. */
export function handFromArrangement({ groups, loose }: Arrangement): Hand {
  const seen = new Map<string, number>();
  const keyed = (cards: CardCode[]) =>
    cards.map((card) => {
      const copy = (seen.get(card) ?? 0) + 1;
      seen.set(card, copy);
      return { key: `${card}#${copy}`, card };
    });
  return [
    ...groups.map((cards, i) => ({ id: `group-${i}`, label: 'Your group', cards: keyed(cards) })),
    { id: LOOSE, label: null, cards: keyed(loose) },
  ];
}

/** Keep the player's arrangement when cards come and go. New cards join the loose ones. */
export function updateHand(hand: Hand, cards: CardCode[]): Hand {
  const wanted = [...cards];
  const kept = hand.map((group) => ({
    ...group,
    cards: group.cards.filter(({ card }) => {
      const at = wanted.indexOf(card);
      if (at >= 0) wanted.splice(at, 1);
      return at >= 0;
    }),
  }));
  const used = new Set(kept.flatMap((g) => g.cards.map((c) => c.key)));
  const added = wanted.map((card) => {
    let copy = 1;
    while (used.has(`${card}#${copy}`)) copy += 1;
    const key = `${card}#${copy}`;
    used.add(key);
    return { key, card };
  });
  return tidy(kept.map((g) => (g.id === LOOSE ? { ...g, cards: [...g.cards, ...added] } : g)));
}

export function removeCard(hand: Hand, key: string): Hand {
  return tidy(hand.map((g) => ({ ...g, cards: g.cards.filter((c) => c.key !== key) })));
}

/** The hand as the engine wants it: loose cards, and the player's groups. */
export function splitHand(hand: Hand): Arrangement {
  const codes = (g: HandGroup) => g.cards.map((c) => c.card);
  return {
    loose: hand.filter((g) => g.id === LOOSE).flatMap(codes),
    groups: hand.filter((g) => g.id !== LOOSE).map(codes),
  };
}

/** Name each group after the meld the engine found in it. */
export function labelGroups(hand: Hand, melds: (Meld | null)[]): Hand {
  return hand.map((group, i) => {
    if (group.id === LOOSE) return group;
    const meld = melds[i];
    return { ...group, label: meld ? meldName(meld) : 'Not a meld yet', valid: meld !== null };
  });
}

export function allCards(hand: Hand): HandCard[] {
  return hand.flatMap((group) => group.cards);
}

function tidy(hand: Hand): Hand {
  const melds = hand.filter((g) => g.id !== LOOSE && g.cards.length > 0);
  const loose = hand.find((g) => g.id === LOOSE);
  return [...melds, loose ?? { id: LOOSE, label: null, cards: [] }];
}

/** Arrange the hand the way the engine's solver laid it out. */
export function applyLayout(hand: Hand, layout: Layout): Hand {
  const pool = allCards(hand);
  const take = (card: CardCode) => {
    const at = pool.findIndex((c) => c.card === card);
    if (at < 0) throw new Error(`${card} is not in this hand`);
    return pool.splice(at, 1)[0];
  };
  const melds = layout.melds.map((meld, i) => ({
    id: `meld-${i}`,
    label: meldName(meld),
    cards: meld.cards.map(take),
  }));
  return tidy([...melds, { id: LOOSE, label: null, cards: layout.leftover.map(take) }]);
}

/** Sort loose cards. Groups the player made are left alone. */
export function sortLoose(hand: Hand, order: SortOrder, wildRank: number): Hand {
  const compare = compareCards(order, wildRank);
  return hand.map((group) =>
    group.id === LOOSE ? { ...group, cards: [...group.cards].sort((a, b) => compare(a.card, b.card)) } : group,
  );
}

export function groupCards(hand: Hand, keys: ReadonlySet<string>): Hand {
  const picked = allCards(hand).filter((c) => keys.has(c.key));
  if (picked.length === 0) return hand;
  const used = new Set(hand.map((g) => g.id));
  let n = 0;
  while (used.has(`group-${n}`)) n += 1;
  const rest = hand.map((g) => ({ ...g, cards: g.cards.filter((c) => !keys.has(c.key)) }));
  return tidy([...rest, { id: `group-${n}`, label: 'Your group', cards: picked }]);
}

export function ungroupCards(hand: Hand, keys: ReadonlySet<string>): Hand {
  const picked = allCards(hand).filter((c) => keys.has(c.key));
  const rest = hand.map((g) => ({ ...g, cards: g.cards.filter((c) => !keys.has(c.key)) }));
  return tidy(rest.map((g) => (g.id === LOOSE ? { ...g, cards: [...g.cards, ...picked] } : g)));
}

/** Move a card so it ends up at `index` in `groupId`, counted without it. */
export function moveCard(hand: Hand, key: string, groupId: string, index: number): Hand {
  const card = allCards(hand).find((c) => c.key === key);
  if (!card || !hand.some((g) => g.id === groupId)) return hand;
  return tidy(
    hand.map((group) => {
      const cards = group.cards.filter((c) => c.key !== key);
      if (group.id === groupId) cards.splice(index, 0, card);
      // A solver label no longer describes a group the player has changed.
      const changed =
        group.id !== LOOSE &&
        cards
          .map((c) => c.key)
          .sort()
          .join() !==
          group.cards
            .map((c) => c.key)
            .sort()
            .join();
      return { ...group, cards, label: changed ? 'Your group' : group.label };
    }),
  );
}

/** Step a card one place left or right, crossing into the next group at an edge. */
export function nudgeCard(hand: Hand, key: string, step: -1 | 1): Hand {
  const at = hand.findIndex((g) => g.cards.some((c) => c.key === key));
  if (at < 0) return hand;
  const group = hand[at];
  const index = group.cards.findIndex((c) => c.key === key) + step;
  if (index >= 0 && index < group.cards.length) return moveCard(hand, key, group.id, index);
  const next = hand[at + step];
  return next ? moveCard(hand, key, next.id, step === 1 ? 0 : next.cards.length) : hand;
}

export interface Placement {
  key: string;
  groupId: string;
  x: number;
  y: number;
  row: number;
  angle: number;
}

export interface Bracket {
  groupId: string;
  label: string | null;
  valid: boolean;
  x: number;
  y: number;
  width: number;
  /** Stacks above the row before, under this row's cards. */
  z: number;
}

export interface HandLayout {
  cardWidth: number;
  cardHeight: number;
  step: number;
  rows: number;
  width: number;
  height: number;
  cards: Placement[];
  brackets: Bracket[];
}

/** Narrowest strip of a card that is still comfortable to tap and read. */
const MIN_STEP = 40;
/** The same, and the smallest card, when the window is too low for anything better. */
const TIGHT_STEP = 32;
const TIGHT_CARD = 44;
const GROUP_GAP = 14;
const LIFT = 16;
const LABEL_HEIGHT = 20;
/** Room at each side for the tilted end cards of a fan. */
const FAN_MARGIN = 9;

interface Row {
  cards: { key: string; groupId: string }[];
}

/**
 * Split the hand over rows of similar length, at a group boundary when one is
 * close to the even split.
 */
function splitRows(hand: Hand, rows: number): Row[] {
  const cards = hand.flatMap((g) => g.cards.map((c) => ({ key: c.key, groupId: g.id })));
  const result: Row[] = [];
  let start = 0;
  for (let row = 0; row < rows; row += 1) {
    const left = cards.length - start;
    const even = Math.ceil(left / (rows - row));
    let end = start + even;
    if (row < rows - 1) {
      const isBoundary = (i: number) => i < cards.length && cards[i].groupId !== cards[i - 1].groupId;
      const near = [0, 1, -1].map((d) => start + even + d).find((i) => i > start && isBoundary(i));
      end = near ?? end;
    }
    result.push({ cards: cards.slice(start, end) });
    start = end;
  }
  return result;
}

function gapsIn(row: Row): number {
  return row.cards.filter((c, i) => i > 0 && c.groupId !== row.cards[i - 1].groupId).length;
}

interface Plan {
  rows: Row[];
  step: number;
  cardWidth: number;
  /** Distance between rows. */
  rowStep: number;
  height: number;
}

/**
 * Place every card for a container width: one gently fanned row when each card
 * can show a finger-wide strip, otherwise two (or more) straight rows. If that is
 * higher than `maxHeight`, use whatever fits and leaves the widest strips to tap.
 */
export function layoutHand(hand: Hand, width: number, maxCardWidth = 96, maxHeight = Infinity): HandLayout {
  const count = allCards(hand).length;
  const labeled = hand.some((g) => g.label !== null);
  const rowGap = labeled ? LABEL_HEIGHT : 6;
  const top = LIFT + (labeled ? LABEL_HEIGHT : 0);
  const fans = (n: number) => n === 1 && !labeled && count > 2;
  const plan = (n: number, cardWidth: number, shown: number): Plan => {
    const rows = splitRows(hand, n);
    const step = Math.min(
      cardWidth + 6,
      ...rows.map(
        (row) =>
          (width - (n === 1 && !labeled ? 2 * FAN_MARGIN : 0) - cardWidth - gapsIn(row) * GROUP_GAP) /
          Math.max(row.cards.length - 1, 1),
      ),
    );
    const rowStep = cardWidth * 1.4 * shown + rowGap;
    return { rows, step, cardWidth, rowStep, height: top + (n - 1) * rowStep + cardWidth * 1.4 + (fans(n) ? 18 : 4) };
  };
  // Rows below cover the lower part of the row above, never its corner.
  const shown = labeled ? 0.72 : 0.62;
  let best: Plan | null = null;
  for (let n = 1; n <= 3; n += 1) {
    best = plan(
      n,
      Math.min(maxCardWidth, n === 1 ? width / Math.min(4.2, Math.max(count, 3) + 0.25) : width / 5.2),
      shown,
    );
    if (best.step >= MIN_STEP || count <= n) break;
  }
  if (best!.height > maxHeight) {
    // How much of a card there is to tap: across, and down where another row covers it.
    const worth = (p: Plan) =>
      Math.min(p.step, MIN_STEP) * 2 +
      (p.rows.length > 1 ? Math.min(p.rowStep - rowGap, MIN_STEP) * 2 : MIN_STEP * 2) +
      p.cardWidth;
    let fit: Plan | null = null;
    for (let n = 1; n <= Math.min(4, count); n += 1) {
      for (let cardWidth = Math.floor(Math.min(maxCardWidth, width / 3)); cardWidth >= TIGHT_CARD; cardWidth -= 2) {
        // The corner takes up 40% of a card's height.
        for (const part of [shown, 0.5, 0.42]) {
          const next = plan(n, cardWidth, part);
          if (next.height > maxHeight || (next.step < TIGHT_STEP && count > 1)) continue;
          if (!fit || worth(next) > worth(fit)) fit = next;
        }
      }
    }
    best = fit ?? plan(best!.rows.length, Math.max(TIGHT_CARD, Math.min(best!.cardWidth, width / 6)), 0.42);
  }
  const { rows, step, cardWidth, rowStep, height } = best!;
  const cardHeight = cardWidth * 1.4;
  const fan = fans(rows.length);

  const cards: Placement[] = [];
  const brackets: Bracket[] = [];
  rows.forEach((row, r) => {
    const used = cardWidth + step * (row.cards.length - 1) + gapsIn(row) * GROUP_GAP;
    let x = Math.max((width - used) / 2, 0);
    const y = LIFT + (labeled ? LABEL_HEIGHT : 0) + r * rowStep;
    row.cards.forEach((card, i) => {
      if (i > 0) {
        x += step + (card.groupId !== row.cards[i - 1].groupId ? GROUP_GAP : 0);
      }
      const offset = row.cards.length > 1 ? (i / (row.cards.length - 1)) * 2 - 1 : 0;
      const angle = fan ? offset * Math.min(count, 9) * 0.9 : 0;
      const sag = fan ? offset * offset * Math.min(count, 9) * 1.6 : 0;
      cards.push({ ...card, x, y: y + sag, row: r, angle });
      const last = brackets.at(-1);
      const next = row.cards[i + 1];
      const visible = next ? step - (next.groupId === card.groupId ? 0 : 4) : cardWidth;
      if (last && i > 0 && last.groupId === card.groupId) {
        last.width = x + visible - last.x;
      } else {
        const group = hand.find((g) => g.id === card.groupId);
        brackets.push({
          groupId: card.groupId,
          label: group?.label ?? null,
          valid: group?.valid ?? true,
          x,
          y: y - LABEL_HEIGHT,
          width: visible,
          z: cards.length - 1,
        });
      }
    });
  });
  return {
    cardWidth,
    cardHeight,
    step,
    rows: rows.length,
    width,
    height,
    cards,
    brackets: brackets.filter((b) => b.label !== null),
  };
}

/** Where a dragged card would land: the slot whose card is nearest the pointer. */
export function dropTarget(
  hand: Hand,
  layout: HandLayout,
  key: string,
  x: number,
  y: number,
): { groupId: string; index: number } | null {
  const others = layout.cards.filter((c) => c.key !== key);
  if (others.length === 0) return null;
  const rowHeight = layout.rows > 1 ? layout.cards.at(-1)!.y / layout.rows : 1;
  const distance = (c: Placement) =>
    Math.abs(x - (c.x + layout.step / 2)) + Math.abs(y - (c.y + layout.cardHeight / 3)) * (rowHeight > 1 ? 2 : 0);
  const nearest = others.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  const group = hand.find((g) => g.id === nearest.groupId)!;
  const index = group.cards.filter((c) => c.key !== key).findIndex((c) => c.key === nearest.key);
  const after = x > nearest.x + layout.step / 2;
  return { groupId: group.id, index: index + (after ? 1 : 0) };
}
