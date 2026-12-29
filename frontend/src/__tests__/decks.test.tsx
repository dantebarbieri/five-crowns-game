import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { DeckPicker } from '@/components/cards/deck-picker';
import { PlayingCard } from '@/components/cards/playing-card';
import { chooseDeck, DECKS, loadDeck, loadSavedDeck, savedDeck } from '@/decks';
import type { Deck } from '@/decks/deck';
import { cardCode, SUITS } from '@/lib/cards';
import type { CardCode } from '@/types';

beforeEach(async () => {
  localStorage.clear();
  await loadSavedDeck();
});

const RANKS = Array.from({ length: 11 }, (_, i) => i + 3);
const ALL: CardCode[] = [...SUITS.flatMap((suit) => RANKS.map((rank) => cardCode(rank, suit))), 'Joker'];

/** WCAG contrast of two colors written as #rrggbb. */
function contrast(a: string, b: string) {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  const [x, y] = [light(a), light(b)];
  return Math.max(x, y) / Math.min(x, y);
}

test('without a choice, or with one it does not know, it is Five Trades', () => {
  expect(savedDeck()).toBe('trades');
  localStorage.setItem('five-crowns.deck', 'tarot');
  expect(savedDeck()).toBe('trades');
  localStorage.setItem('five-crowns.deck', 'regalia');
  expect(savedDeck()).toBe('regalia');
});

test('choosing a deck changes cards on the table and is remembered', async () => {
  const user = userEvent.setup();
  const { container } = render(
    <>
      <div data-testid="table">
        <PlayingCard card="KH" width={90} />
      </div>
      <DeckPicker />
    </>,
  );
  const table = () => screen.getByTestId('table').innerHTML;
  const before = table();
  expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(DECKS.map((d) => d.name));
  expect(screen.getByRole('radio', { name: 'Five Trades' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Nocturne' }));
  expect(screen.getByRole('radio', { name: 'Nocturne' })).toBeChecked();
  await waitFor(() => expect(table()).not.toBe(before));
  expect(savedDeck()).toBe('nocturne');
  // Each choice shows its own cards, whatever is on the table.
  await waitFor(() =>
    expect(container.querySelectorAll('fieldset .playing-card > svg')).toHaveLength(DECKS.length * 4),
  );
});

test('the last of several quick choices wins', async () => {
  await act(() => Promise.all([chooseDeck('lamplight'), chooseDeck('regalia')]));
  expect(savedDeck()).toBe('regalia');
});

test.each(DECKS)('every card of $name is different, also when wild and when small', async ({ id }) => {
  const { Face, viewBox, colors, joker } = await loadDeck(id);
  for (const simple of [false, true]) {
    const faces = new Set<string>();
    for (const card of ALL) {
      for (const wild of card === 'Joker' ? [true] : [false, true]) {
        const { container, unmount } = render(
          <svg viewBox={viewBox}>
            <Face card={card} wild={wild} simple={simple} />
          </svg>,
        );
        faces.add(container.innerHTML);
        unmount();
      }
    }
    expect(faces.size).toBe(55 * 2 + 1);
  }
  const inks = [joker, ...SUITS.flatMap((suit) => [colors(suit, false), colors(suit, true)])];
  for (const { paper, ink } of inks) expect(contrast(paper, ink), `${ink} on ${paper}`).toBeGreaterThanOrEqual(4.5);
});

test('number cards show as many things as their rank, also when wild', async () => {
  for (const id of ['lamplight', 'hilltown', 'regalia'] as const) {
    const { Face, viewBox } = await loadDeck(id);
    for (const suit of SUITS) {
      for (const rank of RANKS.filter((r) => r <= 10)) {
        for (const wild of [false, true]) {
          const { container, unmount } = render(
            <svg viewBox={viewBox}>
              <Face card={cardCode(rank, suit)} wild={wild} simple={false} />
            </svg>,
          );
          expect(container.querySelectorAll('.mv'), `${rank} of ${suit}, ${id}`).toHaveLength(rank);
          unmount();
        }
      }
    }
  }
});

test('Hill Town has the face cards of Lamplight, and its own numbers and back', async () => {
  const [a, b] = await Promise.all([loadDeck('lamplight'), loadDeck('hilltown')]);
  const html = (picture: ReactNode) => render(<svg>{picture}</svg>).container.innerHTML;
  const face = ({ Face }: Deck, card: CardCode) => html(<Face card={card} wild={false} simple={false} />);
  for (const card of ALL) {
    const number = /^\d/.test(card);
    expect(face(a, card) === face(b, card), card).toBe(!number);
  }
  expect(html(<a.Back />)).not.toBe(html(<b.Back />));
});
