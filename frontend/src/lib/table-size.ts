import { useLayoutEffect, useRef, useState } from 'react';
import { isShared } from '@/lib/table';
import type { GameView } from '@/types';

/** Card widths in pixels, for everything on the table at once. */
export interface TableSize {
  wide: boolean;
  pile: number;
  seat: number;
  hand: number;
  meld: number;
  /** Face-down cards shown at each seat. Zero leaves them out. */
  backs: number;
}

const TALL_PHONE = 660;

/** How large cards can be for the whole table to fit in `width` by `height`. */
export function tableSize(view: GameView, width: number, height: number): TableSize {
  const shared = isShared(view);
  const seats = view.player_names.length - (view.viewer === null ? 0 : 1);
  const room = (width - (seats - 1) * 14) / seats - 8;
  if (width < 640) {
    const tall = height >= TALL_PHONE;
    const few = Math.max(4.2 - 0.3 * Math.max(0, 6 - view.hand_sizes[view.viewer ?? 0]), 3.3);
    return {
      wide: false,
      pile: tall ? (shared && view.laid.length === 0 ? 92 : 70) : 56,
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
    pile,
    seat: Math.max(34, Math.min(pile * 0.8, room)),
    hand: pile * 1.15,
    meld: Math.max(32, pile * 0.38),
    backs: shared ? Math.min(pile * 0.5, room / 2) : 0,
  };
}

/** Fits the table into what is left of the window below the top of `ref`. */
export function useTableSize(view: GameView, fill: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 366, height: 640 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      if (width === 0) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const bottom = parseFloat(getComputedStyle(el.parentElement!).paddingBottom) || 0;
      const height = fill ? window.innerHeight - top - bottom : TALL_PHONE;
      setBox((old) => (old.width === width && old.height === height ? old : { width, height }));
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
  return [ref, tableSize(view, box.width, box.height)] as const;
}
