import { useSyncExternalStore } from 'react';
import type { Deck } from './deck';

export type DeckId = 'trades' | 'nocturne' | 'lamplight' | 'hilltown' | 'regalia' | 'original';

/** In the order they are offered. The first is for anyone who has not chosen. */
export const DECKS: { id: DeckId; name: string; load: () => Promise<{ deck: Deck }> }[] = [
  { id: 'trades', name: 'Five Trades', load: () => import('./trades') },
  { id: 'nocturne', name: 'Nocturne', load: () => import('./nocturne') },
  { id: 'lamplight', name: 'Lamplight', load: () => import('./lamplight') },
  { id: 'hilltown', name: 'Hill Town', load: () => import('./hilltown') },
  { id: 'regalia', name: 'Regalia', load: () => import('./regalia') },
  { id: 'original', name: 'Original', load: () => import('./original') },
];

const KEY = 'five-crowns.deck';

export function savedDeck(): DeckId {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked.
  }
  return (DECKS.find((d) => d.id === saved) ?? DECKS[0]).id;
}

const loaded = new Map<DeckId, Deck>();
const listeners = new Set<() => void>();
/** `shown` is on the table. `wanted` is chosen, and differs only while it loads. */
let state: { shown: DeckId | null; wanted: DeckId } = { shown: null, wanted: 'trades' };

const set = (change: Partial<typeof state>) => {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export async function loadDeck(id: DeckId): Promise<Deck> {
  const deck = loaded.get(id) ?? (await DECKS.find((d) => d.id === id)!.load()).deck;
  loaded.set(id, deck);
  return deck;
}

/** Nothing may draw a card before this is done. */
export async function loadSavedDeck() {
  const id = savedDeck();
  await loadDeck(id);
  set({ shown: id, wanted: id });
}

/** Changes every card on the page, and remembers the choice on this device. */
export async function chooseDeck(id: DeckId) {
  set({ wanted: id });
  try {
    await loadDeck(id);
  } catch (error) {
    if (state.wanted === id && state.shown) set({ wanted: state.shown });
    throw error;
  }
  // Another choice may have come in between.
  if (state.wanted !== id) return;
  set({ shown: id });
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // The choice still applies until the page closes.
  }
}

/** The deck on the table. */
export function useDeck(): Deck {
  const id = useSyncExternalStore(subscribe, () => state.shown);
  const deck = id && loaded.get(id);
  if (!deck) throw new Error('No deck is loaded yet');
  return deck;
}

export const useDeckId = () => useSyncExternalStore(subscribe, () => state.wanted);
