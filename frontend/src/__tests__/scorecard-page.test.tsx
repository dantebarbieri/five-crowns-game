import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { ScorecardGameRoute } from '@/routes/scorecard';
import { createGame, getScorecard, saveScorecard } from '@/lib/scorecard';

beforeEach(() => localStorage.removeItem('five-crowns.scorecards'));

test('Enter saves a score and moves to the next player', async () => {
  const game = createGame(['Ann', 'Bo']);
  saveScorecard(game);
  render(
    <MemoryRouter initialEntries={[`/scorecard/${game.id}`]}>
      <Routes>
        <Route path="/scorecard/:id" element={<ScorecardGameRoute />} />
      </Routes>
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByLabelText('Ann, round 1'));
  await user.keyboard('12{Enter}');
  expect(screen.getByLabelText('Bo, round 1')).toHaveFocus();
  await user.keyboard('0{Enter}');
  expect(screen.getByLabelText('Ann, round 2')).toHaveFocus();
  expect(getScorecard(game.id)?.rounds[0].scores).toEqual({ s1: 12, s2: 0 });

  await user.click(screen.getByRole('button', { name: /undo/i }));
  expect(getScorecard(game.id)?.rounds[0].scores).toEqual({ s1: 12 });
});
