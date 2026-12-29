import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { HandView } from '@/components/cards/hand-view';
import { PlayingCard } from '@/components/cards/playing-card';
import { chooseDeck } from '@/decks';
import { cardCode, cardName, SUITS } from '@/lib/cards';
import { handFromCards } from '@/lib/hand';

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 366 });
});

test('every face renders with its name', () => {
  for (const suit of SUITS) {
    for (let rank = 3; rank <= 13; rank += 1) {
      const code = cardCode(rank, suit);
      const { unmount } = render(<PlayingCard card={code} wildRank={5} width={90} />);
      expect(screen.getByRole('img', { name: cardName(code, 5) })).toBeInTheDocument();
      unmount();
    }
  }
});

test('wild cards say so in words, not only color', async () => {
  await chooseDeck('original');
  render(<PlayingCard card="7H" wildRank={7} width={90} />);
  expect(screen.getByRole('img', { name: '7 of hearts, wild' })).toHaveTextContent('WILD');
  await act(() => chooseDeck('trades'));
});

test('a face-down card does not reveal anything', () => {
  render(<PlayingCard card={null} width={90} />);
  expect(screen.getByRole('img', { name: 'Face-down card' })).toHaveTextContent('');
});

test('only a face-up card can move, so a hidden draw gives nothing away', () => {
  const { container } = render(
    <>
      <PlayingCard card={null} play="drawn" />
      <PlayingCard card="KH" play="drawn" />
      <PlayingCard card="KH" play="drawn" playMs={0} />
    </>,
  );
  const plays = [...container.querySelectorAll('.playing-card')].map((el) => el.getAttribute('data-play'));
  expect(plays).toEqual([null, 'drawn', null]);
});

function Harness() {
  const [hand, setHand] = useState(handFromCards(['3H', '9C', 'KD']));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  return (
    <HandView
      hand={hand}
      wildRank={13}
      selected={selected}
      onSelect={(key) => setSelected(new Set([key]))}
      onChange={setHand}
    />
  );
}

test('the hand works from the keyboard', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  const names = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
  await user.tab();
  expect(screen.getByRole('button', { name: '3 of hearts' })).toHaveFocus();
  await user.keyboard('{ArrowRight} ');
  expect(screen.getByRole('button', { name: '9 of clubs' })).toHaveAttribute('aria-pressed', 'true');
  await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  expect(names()).toEqual(['3 of hearts', 'king of diamonds, wild', '9 of clubs']);
  expect(screen.getByText(/Moved to position 3 of 3/)).toBeInTheDocument();
});
