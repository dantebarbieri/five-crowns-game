import type { ComponentType } from 'react';
import type { CardCode, Suit } from '@/types';
import type { CardColors } from './draw';

export interface FaceProps {
  card: CardCode;
  /** A joker, or the round's wild rank. */
  wild: boolean;
  /** Too small for a picture. */
  simple: boolean;
}

/** Everything about how cards look. Each deck is a file of its own, loaded when chosen. */
export interface Deck {
  /** The box `Face` and `Back` draw in, always 5 to 7. */
  viewBox: string;
  Face: ComponentType<FaceProps>;
  Back: ComponentType;
  /** A suit alone, in `currentColor`, inside `markBox`. */
  Mark: ComponentType<{ suit: Suit }>;
  markBox: string;
  /** For a card named in text. */
  colors: (suit: Suit, wild: boolean) => CardColors;
  /** Also marks which rank is wild. */
  joker: CardColors;
  /** Edges of the cards under a pile, from the top down. */
  sides: [string, string];
}
