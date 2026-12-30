import { act, fireEvent, render, screen } from '@testing-library/react';
import { verdict, WhatIfButton } from '@/components/game/what-if';
import type { GameView, WhatIf } from '@/types';

const instead = (points: number): WhatIf['instead'] => ({
  card: '9S',
  discard: 'KH',
  melds: [],
  leftover: ['4S'],
  points,
});
const mine: WhatIf = { player: 0, took: '5D', points: 12, instead: instead(4) };
const dads: WhatIf = { ...mine, player: 1, instead: null };
const bots: WhatIf = { ...mine, player: 2 };
const view = (...what_ifs: WhatIf[]) =>
  ({ player_names: ['You', 'Dad', 'Mia'], wild_rank: 6, went_out: 2, what_ifs }) as unknown as GameView;

test('says how the hand would have compared', () => {
  expect(verdict(mine, 2)).toBe('4 points instead of 12.');
  expect(verdict({ ...mine, instead: instead(1) }, 2)).toBe('1 point instead of 12.');
  expect(verdict({ ...mine, instead: instead(12) }, 2)).toBe('Still 12 points.');
  expect(verdict({ ...mine, points: 0 }, 0)).toBe('You could not have gone out: 4 points left over.');
  expect(verdict({ ...mine, points: 0, instead: instead(0) }, 0)).toBe('You could have gone out with it too.');
  expect(verdict(dads, 2)).toBe('The deck was empty.');
});

test('is only there for people who took a discard last', () => {
  const { container, rerender } = render(<WhatIfButton view={view(bots)} people={[0, 1]} instant />);
  expect(container).toBeEmptyDOMElement();
  rerender(<WhatIfButton view={{ ...view(), what_ifs: undefined }} people={[0, 1]} instant />);
  expect(container).toBeEmptyDOMElement();
});

test('the card turns over before anything is said, and others wait to be asked for', () => {
  vi.useFakeTimers();
  render(<WhatIfButton view={view(mine, dads, bots)} people={[0, 1]} me={0} instant={false} />);
  fireEvent.click(screen.getByRole('button', { name: /^What if/ }));
  expect(screen.getByRole('img', { name: 'Face-down card' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  act(() => void vi.advanceTimersByTime(1200));
  expect(screen.getByRole('img', { name: /^9 of spades/i })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('4 points instead of 12.');
  fireEvent.click(screen.getByRole('button', { name: 'Turn over the card' }));
  expect(screen.getByRole('region', { name: 'Dad' })).toHaveTextContent('The deck was empty.');
  expect(screen.queryByRole('region', { name: 'Mia' })).toBeNull();
  vi.useRealTimers();
});
