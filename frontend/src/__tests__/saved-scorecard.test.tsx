import { readFileSync } from 'node:fs';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { AccountsError } from '@danteb/accounts-client';
import { loadEngine } from '@/lib/engine';
import { listScorecards } from '@/lib/scorecard';
import { sheetView } from '@/lib/scorecard-view';
import { SavedScorecardRoute, SharedScorecardRoute } from '@/routes/saved-scorecard';
import { ScorecardSetupRoute } from '@/routes/scorecard';

const mocks = vi.hoisted(() => ({
  account: null as null | { id: string; kind: string; name: string },
  client: { loginUrl: () => '/accounts/login', getHistoryEntry: vi.fn(), api: vi.fn(), start: vi.fn() },
  sharedScorecard: vi.fn(),
  openScorecardShareDialog: vi.fn(),
}));
vi.mock('@/lib/accounts', () => ({
  useAccount: () => ({ client: mocks.client, account: mocks.account, status: 'ready' }),
  useOnline: () => ({ meta: { accounts: true }, unreachable: false, retry: () => {} }),
}));
vi.mock('@danteb/accounts-client/scorecard-share', () => ({
  sharedScorecard: mocks.sharedScorecard,
  openScorecardShareDialog: mocks.openScorecardShareDialog,
}));

const manual = {
  players: [
    { seatId: 's1', name: 'Ann' },
    { seatId: 's2', name: 'Bo' },
  ],
  rounds: [{ scores: { s1: 0, s2: 12 }, wentOut: ['s1'] }, { scores: { s1: 7, s2: 0 } }],
  details: { rules: 'aunt_janet' },
};

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/scorecard" element={<ScorecardSetupRoute />} />
        <Route path="/scorecard/history/:id" element={<SavedScorecardRoute />} />
        <Route path="/scorecard/shared" element={<SharedScorecardRoute />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeAll(() => loadEngine(readFileSync('pkg/five_crowns_wasm_bg.wasm')));
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.removeItem('five-crowns.scorecards');
  mocks.account = { id: 'ann', kind: 'full', name: 'ann' };
});

test('a sheet becomes the score sheet of a game, and a zero alone is not going out', () => {
  expect(sheetView(manual)).toEqual({
    player_names: ['Ann', 'Bo'],
    round_points: [
      [0, 12],
      [7, 0],
    ],
    totals: [7, 12],
    round_went_out: [0, null],
  });
});

test('a game from the history shows its rules and can be shared', async () => {
  mocks.client.getHistoryEntry.mockResolvedValue({
    manual,
    ended_at: '2026-12-01T19:00:00Z',
    recorded_by: { id: 'bo', name: 'bo' },
  });
  open('/scorecard/history/h1');
  expect(await screen.findByText(/scored by bo.*Aunt Janet/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Share' }));
  await waitFor(() => expect(mocks.openScorecardShareDialog).toHaveBeenCalled());
  const { historyId, request } = mocks.openScorecardShareDialog.mock.calls[0][0];
  expect(historyId).toBe('h1');
  await request('/x', { kind: 'view' }, 'POST');
  expect(mocks.client.api).toHaveBeenCalledWith('/x', { method: 'POST', body: '{"kind":"view"}' });
});

test('someone signed out is asked to sign in, and a game of someone else is not found', async () => {
  mocks.account = null;
  const { unmount } = open('/scorecard/history/h1');
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  expect(mocks.client.getHistoryEntry).not.toHaveBeenCalled();
  unmount();
  mocks.account = { id: 'ann', kind: 'full', name: 'ann' };
  mocks.client.getHistoryEntry.mockRejectedValue(new AccountsError('not_found'));
  open('/scorecard/history/h1');
  expect(await screen.findByRole('alert')).toHaveTextContent('not in your history');
});

test('a shared sheet opens from its link, and says when the link has stopped', async () => {
  mocks.sharedScorecard.mockResolvedValue({
    game: 'fivecrowns',
    ended_at: '2026-12-01T19:00:00Z',
    shared_by: { name: 'ann', seat_id: 's1' },
    manual,
  });
  const { unmount } = open('/scorecard/shared#secret');
  expect(await screen.findByRole('heading', { name: 'A game shared by ann' })).toBeInTheDocument();
  expect(mocks.sharedScorecard).toHaveBeenCalledWith('secret');
  expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  unmount();
  mocks.sharedScorecard.mockRejectedValue(new AccountsError('share_link_invalid'));
  open('/scorecard/shared#old');
  expect(await screen.findByRole('heading', { name: /does not work any more/ })).toBeInTheDocument();
});

test('a new sheet keeps the rules it is played with', async () => {
  open('/scorecard');
  await userEvent.type(screen.getByLabelText('Player 1'), 'Ann');
  await userEvent.type(screen.getByLabelText('Player 2'), 'Bo');
  await userEvent.selectOptions(screen.getByLabelText(/^Rules/), 'aunt_janet');
  await userEvent.click(screen.getByRole('button', { name: 'Start the sheet' }));
  expect(listScorecards()[0].details).toEqual({ rules: 'aunt_janet' });
});
