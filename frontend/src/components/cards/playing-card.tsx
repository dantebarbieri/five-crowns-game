import { memo, useId, type CSSProperties } from 'react';
import type { CardCode, Suit } from '@/types';
import { cardName, parseCard, rankLabel, SUITS } from '@/lib/cards';
import { cn } from '@/lib/utils';
import { CardBackArt, CourtArt, JokerArt } from './art';
import { PALETTES, SuitMark } from './suits';

const PAPER = '#fffdf6';
const FOIL = '#ffe9ad';
const WILD_INK = '#4a2d00';

/** Traditional pip positions, as columns and rows of the middle panel. */
const PIPS: Record<number, [number, number][]> = {
  3: [
    [50, 28],
    [50, 70],
    [50, 112],
  ],
  4: [
    [38, 28],
    [62, 28],
    [38, 112],
    [62, 112],
  ],
  5: [
    [38, 28],
    [62, 28],
    [50, 70],
    [38, 112],
    [62, 112],
  ],
  6: [
    [38, 28],
    [62, 28],
    [38, 70],
    [62, 70],
    [38, 112],
    [62, 112],
  ],
  7: [
    [38, 28],
    [62, 28],
    [50, 49],
    [38, 70],
    [62, 70],
    [38, 112],
    [62, 112],
  ],
  8: [
    [38, 28],
    [62, 28],
    [50, 49],
    [38, 70],
    [62, 70],
    [50, 91],
    [38, 112],
    [62, 112],
  ],
  9: [
    [38, 26],
    [62, 26],
    [38, 55],
    [62, 55],
    [50, 70],
    [38, 85],
    [62, 85],
    [38, 114],
    [62, 114],
  ],
  10: [
    [38, 26],
    [62, 26],
    [50, 40.5],
    [38, 55],
    [62, 55],
    [38, 85],
    [62, 85],
    [50, 99.5],
    [38, 114],
    [62, 114],
  ],
};

const CROWN = 'M-8 5-10-5.5l5.5 4L0-8.5l4.5 7L10-5.5 8 5Z';

/**
 * WILD down the edge, in the strip a fan leaves visible. It stays clear of the
 * pips, so number cards can still be counted.
 */
function WildRibbon() {
  return (
    <g className="part-ribbon">
      <path d="M6.5 71h15v58l-7.5-4.5-7.5 4.5Z" fill="#7a4300" />
      <text
        x="14"
        y="97"
        transform="rotate(-90 14 97)"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontWeight="700"
        fontSize="15"
        letterSpacing="1.6"
        fill="#fff3cf"
      >
        WILD
      </text>
    </g>
  );
}

/** Rank, suit and a crown on wilds. All of it fits the strip left visible in a fan. */
function Corner({ rank, suit, wild, simple }: { rank: number; suit: Suit; wild: boolean; simple: boolean }) {
  const color = PALETTES[suit].main;
  return (
    <g>
      <text
        x="14"
        y="29"
        textAnchor="middle"
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontWeight="700"
        fontSize={rank === 10 ? 29 : 33}
        letterSpacing={rank === 10 ? -1.8 : 0}
        fill={color}
      >
        {rankLabel(rank)}
      </text>
      <SuitMark suit={suit} x={14} y={43.5} size={18} />
      {wild && (
        <g className="part-wild-crown">
          <path d={CROWN} fill={WILD_INK} transform="translate(14 61) scale(0.82)" />
        </g>
      )}
      {wild && !simple && <WildRibbon />}
    </g>
  );
}

function JokerCorner() {
  return (
    <g>
      <path d={CROWN} fill={WILD_INK} transform="translate(13 14) scale(0.95)" />
      <g
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontWeight="700"
        fontSize="17"
        textAnchor="middle"
        fill={WILD_INK}
      >
        {[...'JOKER'].map((letter, i) => (
          <text key={i} x="13" y={35 + i * 14.5}>
            {letter}
          </text>
        ))}
      </g>
    </g>
  );
}

function BothCorners({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <g transform="rotate(180 50 70)">{children}</g>
    </>
  );
}

/** Gold paper and a five-color edge, shared by jokers and the round's wild rank. */
function WildPaper() {
  return (
    <g>
      <rect width="100" height="140" rx="7" fill={FOIL} />
      {SUITS.map((suit, i) => (
        <g key={suit} fill={PALETTES[suit].main}>
          <rect x={6 + i * 17.6} y="1.3" width="17.6" height="2.8" />
          <rect x={6 + (4 - i) * 17.6} y="135.9" width="17.6" height="2.8" />
        </g>
      ))}
      <rect x="0.7" y="0.7" width="98.6" height="138.6" rx="6.5" fill="none" stroke="#c98a12" strokeWidth="1.4" />
    </g>
  );
}

function FaceArt({ code, wild, simple, id }: { code: CardCode; wild: boolean; simple: boolean; id: string }) {
  const face = parseCard(code);
  if (!face) {
    return (
      <>
        <WildPaper />
        <JokerArt />
        <JokerCorner />
      </>
    );
  }
  const { rank, suit } = face;
  const court = rank >= 11;
  return (
    <>
      {wild ? (
        <WildPaper />
      ) : (
        <>
          <rect width="100" height="140" rx="7" fill={PAPER} />
          <rect x="0.5" y="0.5" width="99" height="139" rx="6.6" fill="none" stroke="#c9c3b2" />
        </>
      )}
      {court && !simple && <CourtArt rank={rank as 11 | 12 | 13} suit={suit} id={id} />}
      {!court &&
        !simple &&
        PIPS[rank].map(([x, y]) => (
          <SuitMark key={`${x},${y}`} suit={suit} x={x} y={y} size={rank > 8 ? 17 : 19} flip={y > 70} />
        ))}
      {simple && <SuitMark suit={suit} x={60} y={88} size={54} />}
      {simple ? (
        <Corner {...{ rank, suit, wild, simple }} />
      ) : (
        <BothCorners>
          <Corner {...{ rank, suit, wild, simple }} />
        </BothCorners>
      )}
    </>
  );
}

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

/** Below this width, pips and portraits turn to noise, so show one large suit. */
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
  const id = useId();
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
      <svg viewBox="0 0 100 140" aria-hidden>
        {card === null ? (
          <CardBackArt id={id} />
        ) : (
          <FaceArt code={card} wild={wild} simple={width < SIMPLE_BELOW} id={id} />
        )}
      </svg>
      {selected && (
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className="absolute -top-2.5 left-[34%] !h-5 !w-5 rounded-full bg-[#f0bd4e] shadow"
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
