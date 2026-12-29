import type { CSSProperties, ReactNode } from 'react';
import type { Suit } from '@/types';
import { SUITS } from '@/lib/cards';
import { PALETTES, SUIT_PATHS, SuitMark, type Palette } from './original-suits';

const GOLD = '#e8b13d';
const GOLD_DARK = '#9a6a10';
const INK = '#23262e';

/*
 * Moving parts carry a `part-*` class. `original.css` plays them once when the card
 * gets a `data-play` value, with a gesture of its own for every court card. Wrap a
 * part in its own group: a CSS transform replaces a `transform` attribute on the
 * same element.
 */

/** Cloth pattern, different for every suit, clipped to the robe. */
function Cloth({ suit, palette }: { suit: Suit; palette: Palette }) {
  const spots: [number, number][] = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      spots.push([28 + col * 9 + (row % 2) * 4.5, 56 + row * 6.5]);
    }
  }
  if (suit === 'spades') {
    return (
      <g stroke={palette.light} strokeWidth="1.3" fill="none" opacity="0.75">
        {[52, 58, 64, 70].map((y) => (
          <path key={y} d={`M24 ${y}l6.5 5 6.5-5 6.5 5 6.5-5 6.5 5 6.5-5 6.5 5 6.5-5`} />
        ))}
      </g>
    );
  }
  if (suit === 'hearts') {
    return (
      <g stroke={palette.light} strokeWidth="1.1" fill="none" opacity="0.75">
        {spots.map(([x, y]) => (
          <path key={`${x},${y}`} d={`M${x - 4.5} ${y}a4.5 4.5 0 0 0 9 0`} />
        ))}
      </g>
    );
  }
  return (
    <g opacity="0.85">
      {spots.map(([x, y]) => (
        <SuitMark key={`${x},${y}`} suit={suit} x={x} y={y} size={4.6} fill={palette.light} />
      ))}
    </g>
  );
}

function Face({ palette, stern }: { palette: Palette; stern?: boolean }) {
  return (
    <g>
      <path d="M46.5 44h7v8.5q-3.5 2.5-7 0Z" fill={palette.skin} />
      <path d="M46.5 46.5q3.5 2.6 7 0v2.2q-3.5 2.6-7 0Z" fill={INK} opacity="0.18" />
      <ellipse cx="50" cy="37.5" rx="8.4" ry="10" fill={palette.skin} />
      <g className="part-eyes" fill={INK}>
        <ellipse cx="46.6" cy="37" rx="1.05" ry="1.3" />
        <ellipse className="part-eye" cx="53.4" cy="37" rx="1.05" ry="1.3" />
      </g>
      <g stroke={INK} strokeWidth="0.95" fill="none" strokeLinecap="round">
        <path d={stern ? 'M44.4 34.3l3.7 1M55.6 34.3l-3.7 1' : 'M44.6 34.6q1.8-1.3 3.6-.4M55.4 34.6q-1.8-1.3-3.6-.4'} />
        <path d="M50 37.4l-1 3.2h1.6" strokeWidth="0.7" />
      </g>
    </g>
  );
}

function King({ suit, palette }: { suit: Suit; palette: Palette }) {
  const beard: Record<Suit, string> = {
    stars: 'M41.4 37q-.6 15 8.6 20 9.2-5 8.6-20-3 5.4-8.6 5.4T41.4 37Z',
    hearts: 'M41.4 37q-1.6 12 3 16.5l3-1.6 2.6 3.4 2.6-3.4 3 1.6q4.6-4.5 3-16.5-3 5.4-8.6 5.4T41.4 37Z',
    clubs: 'M41.4 37q-.4 11 8.6 14.2 9-3.2 8.6-14.2-3 5.4-8.6 5.4T41.4 37Z',
    spades: 'M41.4 37q-2.4 17 2.6 24l6-3.4 6 3.4q5-7 2.6-24-3 5.4-8.6 5.4T41.4 37Z',
    diamonds: 'M41.4 37q0 9 5 13l3.6 8 3.6-8q5-4 5-13-3 5.4-8.6 5.4T41.4 37Z',
  };
  return (
    <>
      <g className="part-head">
        <path d="M40.6 30q-2.6 9 .6 18h17.6q3.2-9 .6-18Z" fill={palette.hair} />
        <Face palette={palette} stern />
        <path d={beard[suit]} fill={palette.hair} />
        <path d="M50 42.4q-3.6-1.6-6 1 3.4 1.4 6 .4 2.6 1 6-.4-2.4-2.6-6-1Z" fill={palette.dark} opacity="0.55" />
        <path d="M48.2 45h3.6" stroke="#8f3b34" strokeWidth="1.1" strokeLinecap="round" />
        <g className="part-crown">
          <path
            d="M39.4 30.5 36.8 17l7 5.6L50 14l6.2 8.6 7-5.6-2.6 13.5Q50 27.6 39.4 30.5Z"
            fill={GOLD}
            stroke={GOLD_DARK}
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          <path d="M39 27.4q11-3 22 0l-.5 3.4q-10.5-2.8-21 0Z" fill={palette.main} />
          {[43.5, 50, 56.5].map((x) => (
            <circle key={x} cx={x} cy={x === 50 ? 27.1 : 27.7} r="1.15" fill="#fff7dc" />
          ))}
          {[36.8, 50, 63.2].map((x) => (
            <circle key={x} cx={x} cy={x === 50 ? 13.8 : 16.8} r="1.5" fill={palette.main} />
          ))}
        </g>
      </g>
      <g className="part-prop">
        <path d="M69 34v40" stroke={GOLD} strokeWidth="2.2" />
        <circle cx="69" cy="28.5" r="6" fill="#fff7dc" stroke={GOLD_DARK} strokeWidth="0.8" />
        <g className="part-mark">
          <SuitMark suit={suit} x={69} y={28.5} size={8} />
        </g>
        <ellipse cx="68" cy="63" rx="3.6" ry="3" fill={palette.skin} />
      </g>
    </>
  );
}

function Queen({ suit, palette }: { suit: Suit; palette: Palette }) {
  const hair: Record<Suit, ReactNode> = {
    stars: <path d="M36.5 40q-3-19 13.5-19t13.5 19q3 9-1 17H37.5q-4-8-1-17Z" />,
    hearts: <path d="M38.5 38q-3-16 11.5-16t11.5 16q-2 6 2 10t-1 10q3 3 0 6H37.5q-3-3 0-6-5-6-1-10t2-10Z" />,
    clubs: (
      <g>
        <circle cx="39" cy="30" r="6" />
        <circle cx="61" cy="30" r="6" />
        <circle cx="37.5" cy="39" r="5.5" />
        <circle cx="62.5" cy="39" r="5.5" />
        <circle cx="50" cy="25" r="8" />
        <circle cx="39" cy="47" r="4.5" />
        <circle cx="61" cy="47" r="4.5" />
      </g>
    ),
    spades: <path d="M39 42q-4-20 11-20t11 20l1.5 6h-25ZM45 16a5 5 0 1 0 10 0 5 5 0 1 0-10 0Z" />,
    diamonds: <path d="M39 40q-3-18 11-18t11 18l3 6-3 5 3 5-3 5 2 5h-5l-1-18H43l-1 18h-5l2-5-3-5 3-5-3-5Z" />,
  };
  return (
    <>
      <g className="part-head">
        <g fill={palette.hair}>{hair[suit]}</g>
        <Face palette={palette} />
        <path d="M41.2 36q.8-8.5 8.8-9.5 8 1 8.8 9.5 1.6-11-8.8-12-10.4 1-8.8 12Z" fill={palette.hair} />
        <path d="M47.6 43.6q2.4 1.7 4.8 0-2.4-1.5-4.8 0Z" fill="#b4343f" />
        <g fill={palette.dark} opacity="0.35">
          <circle cx="44.2" cy="41" r="1.5" />
          <circle cx="55.8" cy="41" r="1.5" />
        </g>
        <g className="part-crown">
          <path
            d="M41 27.5q9-4 18 0l1.5-7-5 3L50 16l-5.5 7.5-5-3Z"
            fill={GOLD}
            stroke={GOLD_DARK}
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <SuitMark suit={suit} x={50} y={23.2} size={4.5} />
          {[39.5, 60.5].map((x) => (
            <circle key={x} cx={x} cy={20} r="1.3" fill="#fff7dc" stroke={GOLD_DARK} strokeWidth="0.4" />
          ))}
        </g>
      </g>
      <path
        d="M43 52q7 6.5 14 0"
        fill="none"
        stroke="#fff7dc"
        strokeWidth="1.5"
        strokeDasharray="0.1 2.1"
        strokeLinecap="round"
      />
      <g className="part-prop part-prop-left">
        <path d="M31 72Q33 60 31.5 51" stroke={palette.dark} strokeWidth="1.4" fill="none" />
        <circle cx="31.5" cy="45" r="6.2" fill="#fff7dc" stroke={GOLD_DARK} strokeWidth="0.7" />
        <g className="part-mark">
          <SuitMark suit={suit} x={31.5} y={45} size={8.5} />
        </g>
        <ellipse cx="33" cy="63.5" rx="3.4" ry="2.8" fill={palette.skin} />
      </g>
    </>
  );
}

function Jack({ suit, palette }: { suit: Suit; palette: Palette }) {
  const cap: Record<Suit, string> = {
    stars: 'M37.5 31q-3-12 12-13 15-.500 14.5 11-13-4-26.5 2Z',
    hearts: 'M38 31q-6-5-1-10 7-6 18-3.5 10 2.5 7.5 12.5-12-4-24.5 1Z',
    clubs: 'M38.5 31 37 22l12-7 14 7-1.5 9q-11-4-23 0Z',
    spades: 'M38.5 31q0-7 4-9l17-7q4 8 2 16-11-4-23 0Z',
    diamonds: 'M38 31q-2-10 5-12 11-5 21-1-4 5-2.5 13-11-4-23.5 0Z',
  };
  return (
    <>
      <g className="part-head">
        <path
          d={
            suit === 'clubs' || suit === 'spades'
              ? 'M40.6 32q-1.6 6 .400 11h18q2-5 .400-11Z'
              : 'M40 31q-3.5 9-1.5 17 4 1.5 5-1h13q1 2.5 5 1 2-8-1.5-17Z'
          }
          fill={palette.hair}
        />
        <Face palette={palette} />
        <path d="M47.4 43.5q2.6 1.5 5 -.300" stroke="#9c4a40" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <path d="M41.3 34.5q3-5.5 8.7-5.5t8.7 5.5q1-6-1-7H42.3q-2 1-1 7Z" fill={palette.hair} />
        <g className="part-cap">
          <g className="part-feather">
            <path d="M61 25Q71 21 73 11q-9-.500-14 11Z" fill={palette.light} stroke={palette.dark} strokeWidth="0.7" />
            <path d="M60.5 24.5Q67 20 71.5 12.5" stroke={palette.dark} strokeWidth="0.7" fill="none" />
          </g>
          <path d={cap[suit]} fill={palette.dark} />
          <path d="M37.8 28.6q12-5.3 25-.600l-.200 3.4q-12-4.3-24.6.400Z" fill={GOLD} />
          <circle cx="60.5" cy="26.5" r="2" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.6" />
        </g>
      </g>
      <path
        d="M38.5 52.5q2.5-3 5.5-1.5 2.5-2.5 6-1 3.5-1.5 6 1 3-1.5 5.5 1.5-2 3.5-5 3-3 2.5-6.5 1.5-3.5 1-6.5-1.5-3 .500-5-3Z"
        fill="#fffaf0"
        stroke={palette.dark}
        strokeWidth="0.5"
      />
      <g className="part-badge">
        <circle cx="50" cy="63.5" r="5.6" fill="#fff7dc" stroke={GOLD_DARK} strokeWidth="0.8" />
        <g className="part-mark">
          <SuitMark suit={suit} x={50} y={63.5} size={7.5} />
        </g>
      </g>
    </>
  );
}

const FIGURES = { 11: Jack, 12: Queen, 13: King } as const;

/** Half of a court card. The other half is the same drawing turned around. */
function CourtHalf({ rank, suit, clip }: { rank: 11 | 12 | 13; suit: Suit; clip: string }) {
  const palette = PALETTES[suit];
  const Figure = FIGURES[rank];
  const robe = 'M26 74q0-17 16-22.5h16q16 5.5 16 22.5Z';
  return (
    <g clipPath={`url(#${clip}-half)`}>
      {/* Two suits look the other way, so neighbors are easy to tell apart. */}
      <g transform={suit === 'clubs' || suit === 'diamonds' ? 'matrix(-1 0 0 1 100 0)' : undefined}>
        {rank !== 11 && <path d={robe} fill={palette.dark} transform="translate(0 -1.5)" />}
        <path d={robe} fill={palette.main} />
        <g clipPath={`url(#${clip}-robe)`}>
          <Cloth suit={suit} palette={palette} />
          <path d="M42 51l8 12 8-12Z" fill={rank === 12 ? palette.skin : palette.dark} />
        </g>
        {rank === 13 && (
          <g>
            <path
              d="M34 55q7-5.5 9.5-5L50 64l6.5-14q2.5-.500 9.5 5L52 76h-4Z"
              fill="#fffaf0"
              stroke={palette.dark}
              strokeWidth="0.5"
            />
            <g fill={INK}>
              {[
                [40, 55.5],
                [44, 60.5],
                [47, 67],
                [60, 55.5],
                [56, 60.5],
                [53, 67],
              ].map(([x, y]) => (
                <path key={`${x},${y}`} d={`M${x} ${y}l.9 2.5h-1.8Z`} />
              ))}
            </g>
          </g>
        )}
        <g className={`part-figure figure-${rank === 13 ? 'king' : rank === 12 ? 'queen' : 'jack'}`}>
          <Figure suit={suit} palette={palette} />
        </g>
      </g>
    </g>
  );
}

export function CourtArt({ rank, suit, id }: { rank: 11 | 12 | 13; suit: Suit; id: string }) {
  const palette = PALETTES[suit];
  return (
    <g>
      <defs>
        <clipPath id={`${id}-half`}>
          <path d="M25 9.5H75V66L25 74Z" />
        </clipPath>
        <clipPath id={`${id}-robe`}>
          <path d="M26 74q0-17 16-22.5h16q16 5.5 16 22.5v4H26Z" />
        </clipPath>
      </defs>
      <rect x="25" y="9.5" width="50" height="121" rx="3" fill={palette.light} opacity="0.55" />
      <CourtHalf rank={rank} suit={suit} clip={id} />
      <g transform="rotate(180 50 70)">
        <CourtHalf rank={rank} suit={suit} clip={id} />
      </g>
      <path d="M25 74 75 66" stroke={GOLD} strokeWidth="2.6" />
      <path d="M25 74 75 66" stroke={palette.dark} strokeWidth="0.7" />
      <rect x="25" y="9.5" width="50" height="121" rx="3" fill="none" stroke={palette.main} strokeWidth="1.1" />
    </g>
  );
}

/** A jester whose five-pointed cap carries the five suits. */
export function JokerArt() {
  const points: { suit: Suit; tip: [number, number]; base: [number, number] }[] = [
    { suit: 'stars', tip: [22, 62], base: [33, 74] },
    { suit: 'hearts', tip: [27, 33], base: [40, 63] },
    { suit: 'clubs', tip: [50, 20], base: [50, 58] },
    { suit: 'spades', tip: [73, 33], base: [60, 63] },
    { suit: 'diamonds', tip: [78, 62], base: [67, 74] },
  ];
  return (
    <g transform="translate(13.5 11) scale(0.86)">
      <circle cx="50" cy="78" r="37" fill="#f7ecd0" />
      <g opacity="0.8">
        {SUITS.map((suit, i) => {
          const a = ((i * 72 - 54) * Math.PI) / 180;
          const b = ((i * 72 + 18) * Math.PI) / 180;
          const at = (angle: number) => `${50 + 37 * Math.cos(angle)} ${78 + 37 * Math.sin(angle)}`;
          return (
            <path
              key={suit}
              d={`M${at(a)}A37 37 0 0 1 ${at(b)}`}
              fill="none"
              stroke={PALETTES[suit].main}
              strokeWidth="2.2"
            />
          );
        })}
      </g>
      {/* Ruff */}
      {SUITS.map((suit, i) => (
        <path
          key={suit}
          d="M50 98 41.5 114.5 50 118l8.5-3.5Z"
          fill={PALETTES[suit].main}
          stroke="#fffaf0"
          strokeWidth="0.8"
          transform={`rotate(${(i - 2) * 27} 50 90)`}
        />
      ))}
      <ellipse cx="50" cy="83" rx="15" ry="18" fill="#fbeedd" stroke={INK} strokeWidth="0.9" />
      <path d="M50 65a15 18 0 0 1 0 36Z" fill="#f2d3a6" />
      {points.map(({ suit, tip, base }) => {
        const [tx, ty] = tip;
        const [bx, by] = base;
        const nx = (by - ty) * 0.26;
        const ny = (tx - bx) * 0.26;
        const mx = (tx + bx) / 2;
        const my = (ty + by) / 2 - 5;
        return (
          <path
            key={suit}
            d={`M${bx - nx - 3} ${by - ny + 3}Q${mx - nx} ${my - ny} ${tx} ${ty}Q${mx + nx} ${my + ny} ${bx + nx + 3} ${by + ny + 3}Z`}
            fill={PALETTES[suit].main}
            stroke="#fffaf0"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        );
      })}
      <path d="M31 76Q50 60 69 76l-1.5 5Q50 66 32.5 81Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.7" />
      {points.map(({ suit, tip: [x, y] }, i) => (
        <g key={suit} className="part-bell" style={{ '--bell': i } as CSSProperties}>
          <circle cx={x} cy={y} r="6.3" fill="#fff7dc" stroke={GOLD_DARK} strokeWidth="1" />
          <SuitMark suit={suit} x={x} y={y} size={8.5} />
        </g>
      ))}
      <g fill={INK}>
        <path d="M44 80.5l1.4 3.2-1.4 3.2-1.4-3.2Z" />
        <path className="part-wink" d="M56 80.5l1.4 3.2-1.4 3.2-1.4-3.2Z" />
      </g>
      <circle cx="50" cy="88.5" r="2.5" fill="#c8233a" />
      <g className="part-grin">
        <path d="M41.5 91.5q8.5 8 17 0-1.5 7-8.5 7t-8.5-7Z" fill="#861226" />
        <path d="M43 92.8q7 4.6 14 0l-1.2 1.8q-5.8 2.8-11.6 0Z" fill="#fffaf0" />
      </g>
      <g fill="#e58f86" opacity="0.6">
        <circle cx="40.5" cy="90" r="2.3" />
        <circle cx="59.5" cy="90" r="2.3" />
      </g>
    </g>
  );
}

/** The card back: five crowns turning around a five-petal rosette. */
export function CardBackArt({ id }: { id: string }) {
  const crown = 'M-8 4.5-10-6l5.5 4L0-9l4.5 7L10-6 8 4.5Z';
  const ring = (r: number, turn: number) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = ((i * 72 + turn) * Math.PI) / 180;
      return [50 + r * Math.sin(a), 70 - r * Math.cos(a)] as const;
    });
  return (
    <g>
      <defs>
        <pattern id={`${id}-weave`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 5 5 0l5 5-5 5Z" fill="none" stroke="#3f8a72" strokeWidth="0.7" />
          <circle cx="5" cy="5" r="0.9" fill="#e8b13d" opacity="0.8" />
        </pattern>
      </defs>
      <rect width="100" height="140" rx="7" fill="#fdf8ea" />
      <rect x="4.5" y="4.5" width="91" height="131" rx="4.5" fill="#17473a" />
      <rect x="7" y="7" width="86" height="126" rx="3" fill={`url(#${id}-weave)`} />
      <rect x="7" y="7" width="86" height="126" rx="3" fill="none" stroke="#e8b13d" strokeWidth="1" />
      <circle cx="50" cy="70" r="37.5" fill="#0f3429" stroke="#e8b13d" strokeWidth="1.2" />
      {SUITS.map((suit, i) => (
        <g key={suit} transform={`rotate(${i * 72} 50 70)`} fill="none">
          <ellipse cx="50" cy="60" rx="6.5" ry="11.5" stroke="#e8b13d" strokeWidth="2.6" />
          <ellipse cx="50" cy="60" rx="6.5" ry="11.5" stroke="#0f3429" strokeWidth="0.8" />
        </g>
      ))}
      <circle cx="50" cy="70" r="4.6" fill="#0f3429" stroke="#e8b13d" strokeWidth="1" />
      <circle cx="50" cy="70" r="2" fill="#fdf8ea" />
      {ring(28.5, 0).map(([x, y], i) => (
        <path
          key={SUITS[i]}
          d={crown}
          fill="#f3cc72"
          transform={`translate(${x} ${y}) rotate(${i * 72}) scale(0.62)`}
        />
      ))}
      {ring(25, 36).map(([x, y], i) => (
        <g key={SUITS[i]} transform={`rotate(${i * 72 + 36} ${x} ${y})`}>
          <path d={SUIT_PATHS[SUITS[i]]} fill="#fdf8ea" transform={`translate(${x - 4} ${y - 4}) scale(0.333)`} />
        </g>
      ))}
      {[
        [16, 18, 0],
        [84, 18, 0],
        [16, 122, 180],
        [84, 122, 180],
      ].map(([x, y, turn]) => (
        <path
          key={`${x},${y}`}
          d={crown}
          fill="#e8b13d"
          transform={`translate(${x} ${y}) rotate(${turn}) scale(0.6)`}
        />
      ))}
    </g>
  );
}
