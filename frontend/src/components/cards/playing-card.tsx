import { memo, type CSSProperties } from 'react';
import { useDeck } from '@/decks';
import type { CardCode } from '@/types';
import { cardName, parseCard } from '@/lib/cards';
import { cn } from '@/lib/utils';

/** Drawn from the deck or a pile, discarded, or its rank just turned wild. */
export type CardMoment = 'drawn' | 'played' | 'wild';

export interface PlayingCardProps {
  /** Null shows the back. */
  card: CardCode | null;
  wildRank?: number;
  /** Width in pixels. Height follows at 5 to 7. */
  width?: number;
  selected?: boolean;
  /** Can be drawn or discarded onto now. */
  target?: boolean;
  disabled?: boolean;
  /**
   * Why the card just arrived. Its picture moves once, then settles. Mount the
   * card again (with a new `key`) to play it again. A face-down card never moves,
   * so nothing hints at what it is.
   */
  play?: CardMoment;
  /** Length of that motion in milliseconds. 0 skips it. */
  playMs?: number;
  /** Skip the accessible name when a parent button already gives it. */
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Below this width, number cards and portraits turn to noise, so show one large suit. */
const SIMPLE_BELOW = 50;

export const PlayingCard = memo(function PlayingCard({
  card,
  wildRank,
  width = 72,
  selected,
  target,
  disabled,
  play,
  playMs = 760,
  decorative,
  className,
  style,
}: PlayingCardProps) {
  const { viewBox, Face, Back } = useDeck();
  const simple = width < SIMPLE_BELOW;
  const face = card === null ? null : parseCard(card);
  const wild = card !== null && (face === null || face.rank === wildRank);
  const state = [selected && 'selected', target && 'target', disabled && 'disabled'].filter(Boolean).join(' ');
  return (
    <div
      className={cn('playing-card shrink-0 select-none', className)}
      data-state={state}
      data-card={card !== null && play ? card : undefined}
      data-play={card !== null && playMs > 0 ? play : undefined}
      style={{ width, '--play-ms': `${playMs}ms`, ...style } as CSSProperties}
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': card === null ? 'Face-down card' : cardName(card, wildRank) })}
    >
      <svg viewBox={viewBox} aria-hidden>
        {card === null ? <Back /> : <Face card={card} wild={wild} simple={simple} />}
      </svg>
      {selected && (
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className="absolute -top-2.5 !h-5 !w-5 rounded-full bg-[#f0bd4e]"
          // Clear of the rank, which is larger on small cards.
          style={{ left: simple ? '48%' : '34%' }}
        >
          <path
            d="M4 8.3 7 11.2 12.2 5.2"
            fill="none"
            stroke="#3a2500"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
});

/** A card that turns over when `faceUp` changes. */
export function FlipCard({
  card,
  faceUp,
  wildRank,
  width = 72,
}: {
  card: CardCode;
  faceUp: boolean;
  wildRank?: number;
  width?: number;
}) {
  return (
    <div
      className="flip"
      style={{ width }}
      role="img"
      aria-label={faceUp ? cardName(card, wildRank) : 'Face-down card'}
    >
      <div className="flip-inner" data-face={faceUp ? 'up' : 'down'}>
        <PlayingCard card={card} wildRank={wildRank} width={width} decorative />
        <PlayingCard card={null} width={width} decorative />
      </div>
    </div>
  );
}
