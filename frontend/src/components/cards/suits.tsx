import type { Suit } from '@/types';

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const star = (() => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 11.4 : 5;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    return `${(12 + r * Math.cos(a)).toFixed(2)} ${(12.8 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
})();

/** Suit outlines in a 24 by 24 box. Each has its own silhouette. */
export const SUIT_PATHS: Record<Suit, string> = {
  stars: star,
  hearts:
    'M12 22C5 16.2 1.2 12 1.2 7.6A5.6 5.6 0 0 1 12 5.4 5.6 5.6 0 0 1 22.8 7.6C22.8 12 19 16.2 12 22Z',
  clubs:
    circle(12, 6.2, 4.9) +
    circle(6.1, 13.6, 4.9) +
    circle(17.9, 13.6, 4.9) +
    'M9 8h6l1.5 6h-9ZM10.7 13h2.6q.2 6.8 3.4 9.4H7.3q3.2-2.6 3.4-9.4Z',
  spades:
    'M12 1.2C15.4 6.6 22.4 9.4 22.4 14.4A4.7 4.7 0 0 1 13.4 16.4Q13.7 20.4 16.7 22.6H7.3Q10.3 20.4 10.6 16.4A4.7 4.7 0 0 1 1.6 14.4C1.6 9.4 8.6 6.6 12 1.2Z',
  diamonds: 'M12 .8Q15.6 7.4 20.8 12 15.6 16.6 12 23.2 8.4 16.6 3.2 12 8.4 7.4 12 .8Z',
};

export interface Palette {
  main: string;
  dark: string;
  light: string;
  skin: string;
  hair: string;
}

export const PALETTES: Record<Suit, Palette> = {
  stars: { main: '#b36b00', dark: '#7a4300', light: '#f7d98b', skin: '#c98d5e', hair: '#3a2314' },
  hearts: { main: '#c8233a', dark: '#861226', light: '#f6c1c4', skin: '#f2cda9', hair: '#8c3b1b' },
  clubs: { main: '#1e7d3c', dark: '#0f4f25', light: '#bfe0b9', skin: '#8a5a3c', hair: '#1c1512' },
  spades: { main: '#22252f', dark: '#0e1017', light: '#c4c9d8', skin: '#ecd3bd', hair: '#a9abb5' },
  diamonds: { main: '#1769c2', dark: '#0c3f7c', light: '#b9d8f5', skin: '#e2b184', hair: '#c9922e' },
};

/** A suit drawn inside another SVG, centered on (x, y). */
export function SuitMark({
  suit,
  x,
  y,
  size,
  fill = PALETTES[suit].main,
  flip = false,
}: {
  suit: Suit;
  x: number;
  y: number;
  size: number;
  fill?: string;
  flip?: boolean;
}) {
  const turn = flip ? ` rotate(180 ${x} ${y})` : '';
  return (
    <path
      d={SUIT_PATHS[suit]}
      fill={fill}
      transform={`${turn} translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}
    />
  );
}

export function SuitIcon({ suit, className }: { suit: Suit; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label={suit}>
      <path d={SUIT_PATHS[suit]} fill="currentColor" />
    </svg>
  );
}
