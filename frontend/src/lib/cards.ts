import type { CardCode, Face, Meld, Suit } from '@/types';

export const SUITS: Suit[] = ['stars', 'hearts', 'clubs', 'spades', 'diamonds'];

const LETTERS: Record<string, Suit> = {
  '*': 'stars',
  H: 'hearts',
  C: 'clubs',
  S: 'spades',
  D: 'diamonds',
};

const COURT: Record<string, number> = { J: 11, Q: 12, K: 13 };
const RANK_NAMES: Record<number, string> = { 11: 'jack', 12: 'queen', 13: 'king' };

/** The rank and suit of a card, or null for a joker. */
export function parseCard(code: CardCode): Face | null {
  if (code === 'Joker') return null;
  const suit = LETTERS[code.slice(-1)];
  const text = code.slice(0, -1);
  const rank = COURT[text] ?? Number(text);
  if (!suit || !(rank >= 3 && rank <= 13)) throw new Error(`Unknown card: ${code}`);
  return { rank, suit };
}

export function cardCode(rank: number, suit: Suit): CardCode {
  const letter = Object.keys(LETTERS).find((l) => LETTERS[l] === suit);
  return `${rankLabel(rank)}${letter}`;
}

export function rankLabel(rank: number): string {
  return { 11: 'J', 12: 'Q', 13: 'K' }[rank] ?? String(rank);
}

export function rankName(rank: number): string {
  return RANK_NAMES[rank] ?? String(rank);
}

export function isWild(code: CardCode, wildRank: number): boolean {
  const face = parseCard(code);
  return face === null || face.rank === wildRank;
}

/** Spoken name, such as "7 of hearts, wild". */
export function cardName(code: CardCode, wildRank?: number): string {
  const face = parseCard(code);
  if (!face) return 'Joker, wild';
  const wild = face.rank === wildRank ? ', wild' : '';
  return `${rankName(face.rank)} of ${face.suit}${wild}`;
}

export function meldName(meld: Meld): string {
  if (meld.kind.type === 'book') return `Book of ${rankName(meld.kind.rank)}s`;
  const { start, suit } = meld.kind;
  const end = start + meld.cards.length - 1;
  return `${suit[0].toUpperCase()}${suit.slice(1)} ${rankLabel(start)} to ${rankLabel(end)}`;
}

export type SortOrder = 'rank' | 'suit';

/** Wilds first, then by rank or suit. */
export function compareCards(order: SortOrder, wildRank: number) {
  const key = (code: CardCode) => {
    const face = parseCard(code);
    if (!face) return -1000;
    const suit = SUITS.indexOf(face.suit);
    if (face.rank === wildRank) return -500 + suit;
    return order === 'rank' ? face.rank * 10 + suit : suit * 20 + face.rank;
  };
  return (a: CardCode, b: CardCode) => key(a) - key(b);
}
