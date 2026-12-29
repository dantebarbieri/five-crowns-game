import type { CardCode, Suit } from '@/types';
import { parseCard } from '@/lib/cards';
import type { Deck, FaceProps } from './deck';
import type { DrawnDeck, Rank } from './draw';
import './drawn.css';

const LETTERS: Record<number, Rank> = { 11: 'J', 12: 'Q', 13: 'K' };

/** Makes a deck out of one written as SVG text. Each picture is written once and kept. */
export function drawn(art: DrawnDeck, joker: Deck['joker'], sides: Deck['sides']): Deck {
  const kept = new Map<string, { __html: string }>();
  const keep = (key: string, draw: () => string) => {
    let html = kept.get(key);
    if (!html) kept.set(key, (html = { __html: draw() }));
    return html;
  };
  const face = (card: CardCode, wild: boolean, simple: boolean) => {
    const parsed = parseCard(card);
    if (!parsed) return simple ? art.smallJoker() : art.joker();
    return art[simple ? 'small' : 'face'](parsed.suit, LETTERS[parsed.rank] ?? parsed.rank, wild);
  };
  return {
    viewBox: '0 0 250 350',
    Face: ({ card, wild, simple }: FaceProps) => (
      <g dangerouslySetInnerHTML={keep(`${card} ${wild} ${simple}`, () => face(card, wild, simple))} />
    ),
    Back: () => <g dangerouslySetInnerHTML={keep('back', art.back)} />,
    markBox: '-56 -56 112 112',
    Mark: ({ suit }: { suit: Suit }) => <g dangerouslySetInnerHTML={keep(suit, () => art.mark(suit))} />,
    colors: (suit, wild) => (wild ? art.wildColors(suit) : art.colors[suit]),
    joker,
    sides,
  };
}
