import { useLayoutEffect, useRef, useState } from 'react';
import { isShared } from '@/lib/table';
import type { GameView } from '@/types';

/** Card widths in pixels, for everything on the table at once. */
export interface TableSize {
  /** A tablet or a desktop. */
  wide: boolean;
  /** A phone on its side: the table to the left of the hand, not above it. */
  side: boolean;
  pile: number;
  seat: number;
  hand: number;
  meld: number;
  /** Face-down cards shown at each seat. Zero leaves them out. */
  backs: number;
  /** Width of one seat. */
  seatWidth: number;
  /** The seats have no space for arrows between them. */
  packed: boolean;
  /** The seats take more than one row. */
  wraps: boolean;
  /** Size of the text, which people can enlarge. */
  rem: number;
  /** Height left for the hand. */
  handHeight: number;
}

const TALL_PHONE = 660;
const LOW = 440;
/** What the tallest usual hand takes: one row of large cards, or two smaller ones. */
const handNeeds = (cards: number) => (cards > 7 ? 232 : 172);

/** How large cards can be for the whole table to fit in `width` by `height`. */
export function tableSize(view: GameView, width: number, height: number, rest = 0, rem = 16): TableSize {
  const shared = isShared(view);
  const everyone = view.player_names.length - (view.viewer === null ? 0 : 1);
  const gap = rem / 4;
  const side = height < LOW && width >= 500;
  // Room for "Before you", for a pile with a name next to it, or for "13 cards, 105 pts".
  const least = (side ? (shared ? 2.9 : 5.4) : width >= 640 ? 6 : 2.9) * rem;
  const rows = Math.ceil(everyone / Math.max(1, Math.floor((width + gap) / (least + gap))));
  const seats = Math.ceil(everyone / rows);
  const wraps = rows > 1;
  const packed = wraps || (width - (seats - 1) * 14) / seats < 62;
  const room = (width - (seats - 1) * (packed ? gap : 14)) / seats - (packed ? 3 : 8);
  const seatWidth = wraps
    ? (width - (seats - 1) * gap) / seats - 0.1
    : Math.min(room, width >= 640 && height >= LOW ? 280 : room);
  const handHeight = rest > 0 ? height - rest : Infinity;
  if (side) {
    // Beside the hand: the seats, then the piles with their captions, then two rows of buttons.
    const pile = Math.max(44, Math.min(72, (height - (shared ? 48 : 60) - 94 - 34) / 1.4));
    return {
      wide: false,
      side: true,
      pile,
      seat: Math.max(34, Math.min(height < 280 ? 36 : 40, room / 2)),
      hand: 110,
      meld: 46,
      backs: 0,
      packed,
      wraps,
      seatWidth,
      rem,
      handHeight,
    };
  }
  if (width < 640) {
    const tall = height >= TALL_PHONE;
    const few = Math.max(4.2 - 0.3 * Math.max(0, 6 - view.hand_sizes[view.viewer ?? 0]), 3.3);
    const seatHeight = 56 + (shared ? 0 : Math.max(34, Math.min(50, room)) * 1.4 + 8);
    const fixed = seatHeight + 22 + 90 + 40 + handNeeds(view.hand_sizes[view.viewer ?? 0]);
    const spare = Math.max(56, Math.min((height - fixed) / 1.4, 70));
    return {
      wide: false,
      side: false,
      packed,
      wraps,
      seatWidth,
      rem,
      handHeight,
      pile: tall ? (shared && view.laid.length === 0 ? 92 : 70) : spare,
      seat: Math.max(34, Math.min(tall ? 64 : 50, room)),
      hand: tall ? Math.min(width / few, 120) : 96,
      meld: 46,
      backs: shared && tall && seats <= 4 ? 34 : 0,
    };
  }
  const watching = view.viewer === null;
  const meldRows = Math.ceil(view.laid.length / (view.laid.length > 2 && width >= 1024 ? 3 : 2));
  // Names, captions, the status line and buttons do not grow with the cards.
  const fixed = 180 + (watching ? 0 : 110) + meldRows * 66;
  const perPile = 1.4 * (1 + (shared ? 0.5 : 0.8) + (watching ? 0 : 1.15) + meldRows * 0.38);
  const pile = Math.max(64, Math.min((height - fixed) / perPile, 172));
  return {
    wide: true,
    side: false,
    packed,
    wraps,
    seatWidth,
    rem,
    handHeight,
    pile,
    seat: Math.max(34, Math.min(pile * 0.8, room)),
    hand: pile * 1.15,
    meld: Math.max(32, pile * 0.38),
    backs: shared ? Math.min(pile * 0.5, room / 2) : 0,
  };
}

const barsHeight = () => parseFloat(document.documentElement.style.getPropertyValue('--bars')) || 0;

/** Height of everything above and below the hand. Each such part says so with `data-part`. */
function besidesHand(el: HTMLElement): number {
  const { display } = getComputedStyle(el);
  const parts = [...el.querySelectorAll<HTMLElement>('[data-part]')];
  // On its side, only the seats and the status line share the hand's column.
  const above = display === 'grid' ? parts.filter((p) => p.dataset.part !== 'beside') : parts;
  return above.reduce((sum, p) => sum + p.offsetHeight + (display === 'grid' ? 4 : 8), 0);
}

/** Fits the table into what is left of the window below the top of `ref`. */
export function useTableSize(view: GameView, fill: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 366, height: 640, rest: 0, rem: 16 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      if (width === 0) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const bottom = parseFloat(getComputedStyle(el.parentElement!).paddingBottom) || 0;
      const page = getComputedStyle(el.closest('main') ?? el);
      const height = fill
        ? window.innerHeight - top - bottom - Math.max(parseFloat(page.paddingBottom) || 0, barsHeight())
        : TALL_PHONE;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const rest = fill ? besidesHand(el) : 0;
      setBox((old) =>
        old.width === width && old.height === height && old.rest === rest && old.rem === rem
          ? old
          : { width, height, rest, rem },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  });
  return [ref, tableSize(view, box.width, box.height, box.rest, box.rem)] as const;
}
