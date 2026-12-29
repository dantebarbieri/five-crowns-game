import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cardName, isWild } from '@/lib/cards';
import { allCards, dropTarget, layoutHand, LOOSE, moveCard, nudgeCard, type Hand } from '@/lib/hand';
import { flyFrom } from '@/lib/motion';
import { usePageScrolls, useWidth } from '@/lib/use-width';
import { cn } from '@/lib/utils';
import { PlayingCard } from './playing-card';

const DRAG_THRESHOLD = 6;

interface Drag {
  key: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  active: boolean;
}

export interface HandViewProps {
  hand: Hand;
  wildRank: number;
  selected: ReadonlySet<string>;
  onSelect: (key: string) => void;
  onChange: (hand: Hand) => void;
  /** Card just drawn, marked until the discard. */
  drawnKey?: string | null;
  disabled?: boolean;
  label?: string;
  maxCardWidth?: number;
  maxHeight?: number;
  /** Where new cards come from, for the travel animation. */
  origin?: () => DOMRect | null;
  /** Cards can be focused but not selected or moved. */
  readOnly?: boolean;
  /** The hand was just dealt, so its first cards also travel. */
  dealt?: boolean;
  travelMs?: number;
  pictureMs?: number;
}

/**
 * The player's hand. Tap or press Space to select, drag to rearrange, arrow
 * keys to move focus, Alt with arrow keys to move the card.
 */
export function HandView({
  hand,
  wildRank,
  selected,
  onSelect,
  onChange,
  drawnKey,
  disabled,
  label = 'Your hand',
  maxCardWidth,
  maxHeight,
  origin,
  readOnly,
  dealt,
  travelMs = 420,
  pictureMs,
}: HandViewProps) {
  const [ref, width] = useWidth();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [spoken, setSpoken] = useState('');
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const layout = useMemo(
    () => layoutHand(hand, width || 360, maxCardWidth, maxHeight),
    [hand, width, maxCardWidth, maxHeight],
  );
  const pans = usePageScrolls();
  const cards = allCards(hand);
  const tabStop = cards.some((c) => c.key === focusKey) ? focusKey : cards[0]?.key;

  const seen = useRef<Set<string> | null>(null);
  const opening = useRef(new Set(dealt ? cards.map((c) => c.key) : []));
  useLayoutEffect(() => {
    if (width === 0) return;
    const before = seen.current;
    seen.current = new Set(cards.map((c) => c.key));
    const from = travelMs > 0 && (before || dealt) ? origin?.() : null;
    if (!from) return;
    let order = 0;
    for (const { key } of cards) {
      const el = buttons.current.get(key)?.firstElementChild;
      if (before?.has(key) || !(el instanceof HTMLElement)) continue;
      flyFrom(el, from, { delay: order * 45, duration: travelMs, turn: -10 });
      order += 1;
    }
  });

  const onPointerDown = (key: string) => (e: PointerEvent) => {
    if (disabled || readOnly || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ key, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, active: false });
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const active = drag.active || Math.hypot(dx, dy) > DRAG_THRESHOLD;
    setDrag({ ...drag, dx, dy, active });
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!drag) return;
    if (drag.active && ref.current) {
      const box = ref.current.getBoundingClientRect();
      const target = dropTarget(hand, layout, drag.key, e.clientX - box.left, e.clientY - box.top);
      if (target) onChange(moveCard(hand, drag.key, target.groupId, target.index));
    }
    setDrag(null);
    // The click that follows a drag must not also select the card.
    justDragged.current = drag.active;
  };
  const justDragged = useRef(false);

  const onClick = (key: string) => {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    if (!disabled && !readOnly) onSelect(key);
  };

  const onKeyDown = (key: string) => (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as -1 | 1 | undefined;
    if (!step) return;
    e.preventDefault();
    if (e.altKey) {
      if (disabled || readOnly) return;
      const next = nudgeCard(hand, key, step);
      onChange(next);
      const at = allCards(next).findIndex((c) => c.key === key) + 1;
      const group = next.find((g) => g.cards.some((c) => c.key === key));
      setSpoken(`Moved to position ${at} of ${cards.length}, ${group?.label ?? 'loose cards'}`);
      return;
    }
    const at = cards.findIndex((c) => c.key === key);
    const next = cards[(at + step + cards.length) % cards.length].key;
    setFocusKey(next);
    buttons.current.get(next)?.focus();
  };

  return (
    <div
      ref={ref}
      className="relative w-full outline-none"
      style={{ height: layout.height }}
      role="group"
      aria-label={label}
      tabIndex={-1}
      data-focus-home={readOnly ? undefined : ''}
    >
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      {width > 0 &&
        layout.brackets.map((b) => (
          <div
            key={`${b.groupId}-${b.y}`}
            aria-hidden
            className={cn(
              'font-display absolute flex h-[18px] items-center overflow-hidden rounded-t-md px-1.5 text-[13px] leading-none font-medium whitespace-nowrap',
              b.valid ? 'bg-felt-edge text-felt-foreground' : 'bg-[#f3d9d2] text-[#5c1a10]',
            )}
            style={{ left: b.x, top: b.y, width: b.width, zIndex: b.z }}
          >
            {b.label}
          </div>
        ))}
      {width > 0 &&
        layout.cards.map((place, i) => {
          const { card } = cards[i];
          const dragging = drag?.active && drag.key === place.key;
          const isSelected = selected.has(place.key);
          const lift = isSelected ? 12 : 0;
          const x = place.x + (dragging ? drag.dx : 0);
          const y = place.y - lift + (dragging ? drag.dy : 0);
          const group = hand.find((g) => g.id === place.groupId);
          const parts = [
            cardName(card, wildRank),
            group && group.id !== LOOSE ? `in ${group.label}` : null,
            place.key === drawnKey ? 'just drawn' : null,
          ];
          return (
            <button
              key={place.key}
              ref={(el) => {
                if (el) buttons.current.set(place.key, el);
                else buttons.current.delete(place.key);
              }}
              type="button"
              aria-pressed={readOnly ? undefined : isSelected}
              aria-disabled={disabled || undefined}
              aria-label={parts.filter(Boolean).join(', ')}
              tabIndex={place.key === tabStop ? 0 : -1}
              data-key={place.key}
              data-dragging={dragging || undefined}
              onFocus={() => setFocusKey(place.key)}
              onKeyDown={onKeyDown(place.key)}
              onPointerDown={onPointerDown(place.key)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
              onClick={() => onClick(place.key)}
              className={cn(
                'hand-card absolute top-0 left-0 rounded-md outline-none',
                // Where the page scrolls, a finger moving up or down scrolls it, and one moving
                // sideways picks the card up.
                readOnly ? 'cursor-default' : cn('cursor-pointer', pans ? 'touch-pan-y' : 'touch-none'),
                'focus-visible:z-20 focus-visible:ring-4 focus-visible:ring-[#9fd8ff]',
                dragging && 'cursor-grabbing',
              )}
              style={{
                zIndex: dragging ? 50 : i,
                transform: `translate(${x}px, ${y}px) rotate(${dragging ? 0 : place.angle}deg)`,
              }}
            >
              <PlayingCard
                card={card}
                wildRank={wildRank}
                width={layout.cardWidth}
                selected={isSelected}
                play={
                  place.key === drawnKey
                    ? 'drawn'
                    : opening.current.has(place.key) && isWild(card, wildRank)
                      ? 'wild'
                      : undefined
                }
                playMs={pictureMs}
                decorative
              />
              {place.key === drawnKey && !isSelected && (
                <span aria-hidden className="absolute inset-0 rounded-md ring-2 ring-[#4aa8df]" />
              )}
              {place.key === drawnKey && place.row === layout.rows - 1 && (
                <span
                  aria-hidden
                  // At the foot, clear of the picture. In a covered row the blue edge has to do.
                  className="font-display absolute bottom-px left-px rounded-r bg-[#9fd8ff] px-1 text-xs leading-4 font-bold text-[#06263d]"
                >
                  NEW
                </span>
              )}
            </button>
          );
        })}
    </div>
  );
}
