import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { PlayingCard } from '@/components/cards/playing-card';
import { prefersReducedMotion } from '@/lib/motion';
import type { CardCode } from '@/types';

interface Flight {
  id: number;
  /** Null flies face down, for a card only its new owner has seen. */
  card: CardCode | null;
  from: DOMRect;
  to: DOMRect;
  ms: number;
}

function FlyingCard({ flight, wildRank, onDone }: { flight: Flight; wildRank: number; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { from, to, ms, card } = flight;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate) return onDone();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const animation = el.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 18}px) scale(1.12)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0.2 },
      ],
      { duration: ms, easing: 'ease-in-out', fill: 'forwards' },
    );
    animation.onfinish = onDone;
    return () => animation.cancel();
    // One flight, one animation.
  }, []);
  return (
    <div ref={ref} className="absolute" style={{ left: from.left, top: from.top }}>
      <PlayingCard card={card} wildRank={wildRank} width={from.width} decorative />
    </div>
  );
}

/** Cards traveling from a pile to another player. Purely decorative. */
export function useFlights(wildRank: number) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const next = useRef(0);
  const fly = useCallback((flight: Omit<Flight, 'id'>) => {
    if (flight.ms <= 0 || prefersReducedMotion() || flight.from.width === 0) return;
    setFlights((now) => [...now, { ...flight, id: next.current++ }]);
  }, []);
  const layer = (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {flights.map((flight) => (
        <FlyingCard
          key={flight.id}
          flight={flight}
          wildRank={wildRank}
          onDone={() => setFlights((now) => now.filter((f) => f.id !== flight.id))}
        />
      ))}
    </div>
  );
  return { fly, layer };
}
