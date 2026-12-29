import { render, screen } from '@testing-library/react';
import { ScoreSheet } from '@/components/game/results';
import type { GameView } from '@/types';

const view = {
  player_names: ['Ann', 'Ben'],
  totals: [0, 12],
  round_points: [[0, 0], [0, 12], [0, 0]],
  round_went_out: [1, 0, null],
} as unknown as GameView;

const cells = () => screen.getAllByRole('cell').map((cell) => cell.textContent);

test('the score sheet marks who went out, not everyone who scored nothing', () => {
  render(<ScoreSheet view={view} />);
  expect(cells().slice(0, 6)).toEqual(['0', 'Went out, 0', 'Went out, 0', '12', '0', '0']);
  expect(screen.getByText('Went out first')).toBeInTheDocument();
});

test('a server that does not say who went out gets no marks', () => {
  render(<ScoreSheet view={{ ...view, round_went_out: undefined }} />);
  expect(cells()).not.toContain('Went out, 0');
  expect(screen.queryByText('Went out first')).toBeNull();
});
