import '@testing-library/jest-dom/vitest';
import { loadSavedDeck } from '@/decks';

// The app does this before it draws anything.
await loadSavedDeck();
