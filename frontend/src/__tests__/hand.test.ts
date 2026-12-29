import fixture from '@/fixtures/gallery.json';
import {
  allCards,
  applyLayout,
  dropTarget,
  groupCards,
  handFromCards,
  layoutHand,
  LOOSE,
  moveCard,
  nudgeCard,
  sortLoose,
  ungroupCards,
} from '@/lib/hand';
import type { Layout } from '@/types';

const hands = fixture.hands as unknown as { wild_rank: number; cards: string[]; best: Layout }[];
const codes = (hand: ReturnType<typeof handFromCards>) => allCards(hand).map((c) => c.card);

test('copies of the same card get their own keys', () => {
  const keys = allCards(handFromCards(['7H', '7H', 'Joker', 'Joker'])).map((c) => c.key);
  expect(new Set(keys).size).toBe(4);
});

test('a suggested layout keeps every card', () => {
  for (const { cards, best } of hands) {
    const hand = applyLayout(handFromCards(cards), best);
    expect(codes(hand).sort()).toEqual([...cards].sort());
    expect(hand.at(-1)!.id).toBe(LOOSE);
    expect(hand.at(-1)!.cards.map((c) => c.card)).toEqual(best.leftover);
  }
});

test('sorting puts wilds first', () => {
  const hand = handFromCards(['9H', '3C', 'Joker', '7D', '3H']);
  expect(codes(sortLoose(hand, 'rank', 7))).toEqual(['Joker', '7D', '3H', '3C', '9H']);
  expect(codes(sortLoose(hand, 'suit', 7))).toEqual(['Joker', '7D', '3H', '9H', '3C']);
});

test('grouping, ungrouping and moving cards', () => {
  let hand = handFromCards(['9H', '9C', '9D', '4S']);
  hand = groupCards(hand, new Set(['9H#1', '9C#1', '9D#1']));
  expect(hand.map((g) => g.cards.length)).toEqual([3, 1]);
  hand = nudgeCard(hand, '4S#1', -1);
  expect(hand[0].cards.map((c) => c.card)).toEqual(['9H', '9C', '9D', '4S']);
  hand = moveCard(hand, '4S#1', LOOSE, 0);
  expect(hand[1].cards.map((c) => c.card)).toEqual(['4S']);
  hand = ungroupCards(hand, new Set(['9H#1', '9C#1', '9D#1']));
  expect(hand).toHaveLength(1);
});

test('changing a suggested meld drops its label', () => {
  const { cards, best } = hands[2];
  const hand = applyLayout(handFromCards(cards), best);
  const key = hand[0].cards[0].key;
  expect(moveCard(hand, key, LOOSE, 0)[0].label).toBe('Your group');
  expect(moveCard(hand, key, hand[0].id, 2)[0].label).toBe(hand[0].label);
});

test.each([320, 366, 700, 1056])('14 cards fit %d pixels with room to tap', (width) => {
  const { cards, best } = hands[2];
  for (const hand of [handFromCards(cards), applyLayout(handFromCards(cards), best)]) {
    const layout = layoutHand(hand, width);
    expect(layout.cards).toHaveLength(14);
    expect(layout.step).toBeGreaterThanOrEqual(width < 366 ? 31 : 38);
    for (const card of layout.cards) {
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + layout.cardWidth).toBeLessThanOrEqual(width + 0.5);
    }
  }
});

test('a card dropped on the first card lands before it', () => {
  const hand = handFromCards(['3H', '4H', '5H', '6H']);
  const layout = layoutHand(hand, 366);
  const first = layout.cards[0];
  expect(dropTarget(hand, layout, '6H#1', first.x, first.y + 10)).toEqual({ groupId: LOOSE, index: 0 });
});
