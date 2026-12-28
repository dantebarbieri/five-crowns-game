import { inspectSave } from '@/lib/engine';
import type { SaveInfo } from '@/types';

export interface StoredGame {
  id: string;
  updated: number;
  text: string;
  info: SaveInfo;
}

const KEY = 'five-crowns.games';
const REPLAY_KEY = 'five-crowns.replay';
const LIMIT = 30;

export function listGames(): StoredGame[] {
  try {
    const games = JSON.parse(localStorage.getItem(KEY) ?? '[]') as StoredGame[];
    return games.sort((a, b) => b.updated - a.updated);
  } catch {
    return [];
  }
}

export function getGame(id: string): StoredGame | undefined {
  return listGames().find((g) => g.id === id);
}

/** Returns false if the browser refused to store it. */
export function storeGame(id: string, text: string): boolean {
  const others = listGames().filter((g) => g.id !== id);
  const game = { id, updated: Date.now(), text, info: inspectSave(text) };
  try {
    localStorage.setItem(KEY, JSON.stringify([game, ...others].slice(0, LIMIT)));
    return true;
  } catch {
    return false;
  }
}

export function deleteGame(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(listGames().filter((g) => g.id !== id)));
}

export function newGameId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function exportGame(text: string, names: string[]): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const slug = names
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  link.download = `five-crowns-${slug || 'game'}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Hand a save to the replay page without storing it in the list. */
export function setReplay(text: string): void {
  sessionStorage.setItem(REPLAY_KEY, text);
}

export function getReplay(): string | null {
  return sessionStorage.getItem(REPLAY_KEY);
}

export function clearReplay(): void {
  sessionStorage.removeItem(REPLAY_KEY);
}
