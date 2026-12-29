import { useDeck } from '@/decks';
import type { Suit } from '@/types';

/** A suit as the chosen deck draws it, in the color of the text around it. */
export function SuitIcon({ suit, className }: { suit: Suit; className?: string }) {
  const { markBox, Mark } = useDeck();
  return (
    <svg viewBox={markBox} className={className} role="img" aria-label={suit}>
      <Mark suit={suit} />
    </svg>
  );
}
