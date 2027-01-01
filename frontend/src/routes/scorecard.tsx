import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { cardPoints } from '@/lib/engine';

import { rankLabels as ranks } from '@/lib/scorecard';
export function scoreLeftovers(text: string, round: number) {
  const cards =
    text.trim().toUpperCase() === 'NONE'
      ? []
      : text
          .trim()
          .toUpperCase()
          .split(/[\s,]+/)
          .map((c) => (c === 'JOKER' ? 'Joker' : c));
  if (cards.length > round + 3 || cards.some((c) => !ranks.includes(c))) return null;
  // Suit has no effect on the value of an unmatched card.
  return {
    cards:cards.map(c=>ranks.indexOf(c)+3),
    score: cards.reduce((sum, c) => sum + cardPoints(c === 'Joker' ? c : c + 'H', round + 3), 0),
  };
}
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Crown, Trash2, Undo2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/field';
import { ruleSets } from '@/lib/engine';
import { ScorecardAccount, useDeleteSheet } from '@/components/scorecard-account';
import {
  clearRound,
  createGame,
  currentRound,
  dealer,
  deleteScorecard,
  edited,
  getScorecard,
  handSize,
  leaders,
  listScorecards,
  markWentOut,
  parseScore,
  ROUNDS,
  saveScorecard,
  setScore,
  standings,
  totals,
  wildCard,
  type ManualGame,
} from '@/lib/scorecard';
import { cn } from '@/lib/utils';

const MAX_PLAYERS = 12;

function ManualBadge() {
  return (
    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      Manual
    </span>
  );
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function PastGames() {
  const [games, setGames] = useState(listScorecards);
  const { remove, problem } = useDeleteSheet();
  if (games.length === 0) return null;
  return (
    <section aria-labelledby="past-sheets" className="space-y-3">
      <h2 id="past-sheets" className="font-display text-2xl font-bold">
        Your score sheets
      </h2>
      <ul className="space-y-2">
        {games.map((game) => {
          const round = currentRound(game);
          const winners = game.result?.winners.map((id) => game.players.find((p) => p.seatId === id)?.name);
          return (
            <li key={game.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="truncate">{game.players.map((p) => p.name).join(', ')}</span>
                  <ManualBadge />
                </p>
                <p className="text-sm text-muted-foreground">
                  {when(game.startedAt)},{' '}
                  {round === null ? `won by ${winners?.join(' and ')}` : `round ${round + 1} of ${ROUNDS}`}
                </p>
              </div>
              <Button asChild size="sm">
                <Link to={`/scorecard/${game.id}`}>{round === null ? 'View' : 'Continue'}</Link>
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Delete this score sheet"
                onClick={async () => {
                  if (!(await remove(game))) return;
                  deleteScorecard(game.id);
                  setGames(listScorecards());
                }}
              >
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ul>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </section>
  );
}

export function ScorecardSetupRoute() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const from = params.get('from');
  const [names, setNames] = useState<string[]>(() => {
    const previous = from ? getScorecard(from) : undefined;
    return previous ? previous.players.map((p) => p.name) : ['', ''];
  });
  const [first, setFirst] = useState(() => {
    const previous = from ? getScorecard(from) : undefined;
    // With the same players, the deal moves on to the next person.
    return previous ? (previous.firstDealer + 1) % previous.players.length : 0;
  });
  const [rules, setRules] = useState(() => (from && getScorecard(from)?.details?.rules) || 'standard');
  const [problem, setProblem] = useState<string | null>(null);
  const filled = names.map((n) => n.trim()).filter(Boolean);

  const update = (next: string[]) => {
    setNames(next);
    setProblem(null);
    if (first >= next.length) setFirst(0);
  };
  const move = (i: number, by: number) => {
    const next = [...names];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    if (first === i) setFirst(i + by);
    else if (first === i + by) setFirst(i);
    setNames(next);
  };
  const start = (e: FormEvent) => {
    e.preventDefault();
    if (filled.length < 2) return setProblem('Enter at least two names.');
    if (new Set(filled.map((n) => n.toLowerCase())).size !== filled.length) {
      return setProblem('Give each player a different name.');
    }
    // The dealer is picked from the list with blanks in it.
    const dealerName = names[first]?.trim();
    const game = createGame(filled, Math.max(0, filled.indexOf(dealerName)), new Date(), rules);
    if (!saveScorecard(game))
      return setProblem('This browser would not save the sheet. Free some storage and try again.');
    navigate(`/scorecard/${game.id}`);
  };

  return (
    <main className="mx-auto max-w-lg space-y-8 gutter py-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold">Score a table game</h1>
        <p className="text-muted-foreground">
          Playing with real cards? Keep score here instead of on paper. It works offline and is saved on this
          device.
        </p>
      </div>
      <form onSubmit={start} className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">Players, in seating order</legend>
          {names.map((name, i) => (
            <div key={i} className="flex items-center gap-1">
              <Input
                aria-label={`Player ${i + 1}`}
                placeholder={`Player ${i + 1}`}
                value={name}
                autoComplete="off"
                enterKeyHint="next"
                onChange={(e) => update(names.map((n, at) => (at === i ? e.target.value : n)))}
              />
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Move player ${i + 1} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Move player ${i + 1} down`}
                disabled={i === names.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove player ${i + 1}`}
                disabled={names.length <= 2}
                onClick={() => update(names.filter((_, at) => at !== i))}
              >
                <X />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={names.length >= MAX_PLAYERS}
            onClick={() => update([...names, ''])}
          >
            Add a player
          </Button>
        </fieldset>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">First dealer</span>
          <NativeSelect value={first} onChange={(e) => setFirst(Number(e.target.value))}>
            {names.map((name, i) => (
              <option key={i} value={i}>
                {name.trim() || `Player ${i + 1}`}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Rules</span>
          <NativeSelect value={rules} onChange={(e) => setRules(e.target.value)}>
            {ruleSets().map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </NativeSelect>
          <span className="block text-sm text-muted-foreground">
            Only kept as a note. Scoring is the same.
          </span>
        </label>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <Button type="submit" size="lg">
          Start the sheet
        </Button>
      </form>
      <PastGames />
    </main>
  );
}

function ScoreCell({
  preferred,
  game,
  round,
  seat,
  column,
  onScore,
  onFocusRound,
}: {
  game: ManualGame;
  round: number;
  seat: string;
  column: number;
  preferred: boolean;
  onScore: (score: number | null, cards?: number[]) => void;
  onFocusRound: () => void;
}) {
  const stored = game.rounds[round].scores[seat];
  const cards = game.rounds[round].cards?.[seat]?.map(c=>ranks[c-3]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [quick, setQuick] = useState(false);
  const [draft, setDraft] = useState('');
  const result = draft ? scoreLeftovers(draft, round) : null;
  const detailed = !quick && (preferred || !!cards);
  function open() {
    onFocusRound();
    setDraft(cards ? cards.join(' ') || 'None' : '');
    dialog.current?.showModal();
    dialog.current?.querySelector('input')?.select();
  }
  const out = game.rounds[round].wentOut?.includes(seat);
  const [text, setText] = useState(stored === undefined ? '' : String(stored));
  const [bad, setBad] = useState(false);
  useEffect(() => setText(stored === undefined ? '' : String(stored)), [stored]);
  const player = game.players.find((p) => p.seatId === seat)?.name;

  const commit = () => {
    if (text.trim() === '') {
      if (stored !== undefined) onScore(null);
      return setBad(false);
    }
    const score = parseScore(text);
    if (score === null) return setBad(true);
    setBad(false);
    if (score !== stored) onScore(score);
  };
  const next = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    commit();
    if (!advance()) e.currentTarget.blur();
  };
  const advance = () => {
    const players = game.players.length;
    const at = round * players + column + 1;
    const target = document.querySelector<HTMLInputElement>(
      `[data-cell="${Math.floor(at / players)}-${at % players}"]`,
    );
    if (target) target.focus();
    return !!target;
  };

  return (
    <td className="p-1">
      <div className="relative">
        <input
          data-cell={`${round}-${column}`}
          readOnly={detailed}
          onClick={detailed ? open : undefined}
          placeholder={detailed ? 'Cards' : ''}
          aria-label={`${player}, round ${round + 1}`}
          aria-invalid={bad || undefined}
          inputMode="numeric"
          pattern="[0-9]*"
          enterKeyHint="next"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={
            detailed
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open();
                  }
                }
              : next
          }
          onFocus={(e) => {
            onFocusRound();
            e.currentTarget.select();
          }}
          className={cn(
            'h-10 w-full min-w-12 rounded-md border border-input bg-card px-2 text-center text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 touch:h-11',
            bad && 'border-destructive',
            out && 'pr-5 font-semibold',
          )}
        />
        {out && (
          <Crown
            aria-label="Went out"
            className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 -translate-y-1/2 text-primary"
          />
        )}
      </div>
      {cards && <div className="max-w-28 text-xs">{cards.join(' ') || 'None'}</div>}
      <button
        className="text-xs underline p-1"
        type="button"
        onClick={detailed ? () => setQuick(true) : open}
      >
        {detailed ? 'Quick points' : 'Enter cards'}
      </button>
      <dialog
        ref={dialog}
        aria-label="Unmatched cards"
        className="m-auto w-96 max-w-[95vw] rounded-xl bg-card text-foreground p-4 shadow-lg backdrop:bg-black/50"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!result) return;
            onScore(result.score, result.cards);
            setQuick(false);
            setBad(false);
            setText(String(result.score));
            dialog.current?.close();
            requestAnimationFrame(advance);
          }}
        >
          <strong>
            {player} · {wildCard(round)} wild
          </strong>
          <p className="my-2">
            Type unmatched ranks separated by spaces or tap cards. Choose None for zero points.
          </p>
          <input
            aria-label="Unmatched ranks"
            className="w-full rounded border p-2 text-base"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="grid grid-cols-4 gap-1 my-3">
            {ranks.map((c) => (
              <button
                key={c}
                type="button"
                className="rounded bg-muted py-3"
                onClick={() => setDraft(draft.toLowerCase() === 'none' ? c : `${draft.trim()} ${c}`.trim())}
              >
                {c}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setDraft('None')}>
            None
          </button>{' '}
          ·{' '}
          <button
            type="button"
            onClick={() =>
              setDraft(
                draft
                  .trim()
                  .split(/[\s,]+/)
                  .slice(0, -1)
                  .join(' '),
              )
            }
          >
            Undo card
          </button>
          <p className="my-3 font-bold" role="status">
            {result ? `${result.score} points` : `Enter up to ${round + 3} cards.`}
          </p>
          <div className="flex justify-between">
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button
              className="rounded bg-primary text-primary-foreground p-2 disabled:opacity-50"
              disabled={!result}
            >
              Save & next
            </button>
          </div>
        </form>
      </dialog>
    </td>
  );
}

function FinalStandings({ game }: { game: ManualGame }) {
  const table = standings(game);
  const winners = table.filter((s) => s.place === 1);
  return (
    <section aria-labelledby="standings" className="space-y-3 rounded-xl bg-felt p-5 text-felt-foreground">
      <h2 id="standings" className="font-display text-3xl font-bold">
        {winners.length > 1
          ? `A tie: ${winners.map((w) => w.name).join(' and ')} win`
          : `${winners[0].name} wins`}
      </h2>
      <ol className="space-y-1">
        {table.map((s) => (
          <li key={s.seatId} className="flex justify-between gap-4 tabular-nums">
            <span>
              {s.place}. {s.name}
            </span>
            <span className="font-semibold">{s.total}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm opacity-80">Fix any score in the sheet below and the standings follow.</p>
    </section>
  );
}

export function ScorecardGameRoute() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [game, setGame] = useState(() => getScorecard(id));
  const [history, setHistory] = useState<ManualGame[]>([]);
  const [saved, setSaved] = useState(true);
  const [focused, setFocused] = useState<number | null>(null);
  const [preferred, setPreferred] = useState(() => localStorage.getItem('five-crowns.detailed') === '1');
  const { remove, problem } = useDeleteSheet();
  const latest = useRef(game);
  latest.current = game;
  // Account updates are not edits, so they skip the undo list.
  const store = useCallback((update: (game: ManualGame) => ManualGame) => {
    if (!latest.current) return;
    const next = update(latest.current);
    latest.current = next;
    setGame(next);
    setSaved(saveScorecard(next));
  }, []);

  useEffect(() => {
    setGame(getScorecard(id));
    setHistory([]);
  }, [id]);

  if (!game) {
    return (
      <main className="gutter mx-auto max-w-lg py-6">
        <h1 className="font-display text-3xl font-bold">There is no score sheet here</h1>
        <p className="mt-2">
          It may have been deleted, or saved in another browser.{' '}
          <Link to="/scorecard" className="underline underline-offset-4">
            Start a new sheet
          </Link>
        </p>
      </main>
    );
  }

  const change = (next: ManualGame) => {
    if (next === game) return;
    next = edited(next);
    setHistory((h) => [...h.slice(-99), game]);
    setGame(next);
    setSaved(saveScorecard(next));
  };
  const undo = () => {
    const previous = history.at(-1);
    if (!previous) return;
    // The account copy is whatever was saved last, not what it was then.
    const restored = edited({ ...previous, account: game.account });
    setHistory(history.slice(0, -1));
    setGame(restored);
    setSaved(saveScorecard(restored));
  };

  const live = currentRound(game);
  const active = focused ?? live;
  const sum = totals(game);
  const ahead = leaders(game);
  const finished = live === null;
  const rules = game.details?.rules && ruleSets().find((r) => r.id === game.details?.rules)?.name;

  return (
    <main className="mx-auto max-w-5xl space-y-5 gutter py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-bold">
            Score sheet <ManualBadge />
          </h1>
          <p className="text-sm text-muted-foreground">
            Started {when(game.startedAt)}.{' '}
            {live === null
              ? 'All eleven rounds are in.'
              : `Round ${live + 1}: ${dealer(game, live).name} deals.`}
            {rules && ` Rules: ${rules}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={undo} disabled={history.length === 0}>
            <Undo2 /> Undo
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to={`/scorecard?from=${game.id}`}>New game, same players</Link>
          </Button>
        </div>
      </div>
      {!saved && (
        <p role="alert" className="text-sm text-destructive">
          This browser would not save the sheet. Keep the page open, or free some storage.
        </p>
      )}

      {finished && <FinalStandings game={game} />}
      <ScorecardAccount game={game} onStore={store} />

      {active !== null && (
        <section aria-label="This round" className="space-y-2 rounded-xl border bg-card p-3">
          <p className="text-sm">
            <span className="font-semibold">Round {active + 1}</span>: {wildCard(active)}s wild,{' '}
            {handSize(active)} cards, {dealer(game, active).name} deals. Who went out?
          </p>
          <div className="flex flex-wrap gap-2">
            {game.players.map((p) => (
              <Button
                key={p.seatId}
                size="sm"
                variant={game.rounds[active].wentOut?.includes(p.seatId) ? 'default' : 'outline'}
                onClick={() => change(markWentOut(game, active, p.seatId))}
              >
                <Crown /> {p.name}
              </Button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              disabled={Object.keys(game.rounds[active].scores).length === 0}
              onClick={() => {
                if (window.confirm(`Clear every score in round ${active + 1}?`))
                  change(clearRound(game, active));
              }}
            >
              Clear round
            </Button>
          </div>
        </section>
      )}

      <label className="block py-2">
        <input
          type="checkbox"
          checked={preferred}
          onChange={(e) => {
            setPreferred(e.target.checked);
            localStorage.setItem('five-crowns.detailed', e.target.checked ? '1' : '0');
          }}
        />{' '}
        Detailed scoring by default
      </label>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b">
              <th scope="col" className="sticky left-0 z-10 bg-card p-2 text-left font-medium">
                Wild
              </th>
              {game.players.map((p) => (
                <th key={p.seatId} scope="col" className="p-2 text-center font-semibold">
                  <span className="inline-flex items-center gap-1">
                    {ahead.includes(p.seatId) && (
                      <Crown aria-label="Leading" className="size-4 text-primary" />
                    )}
                    {p.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {game.rounds.map((_, r) => (
              <tr
                key={r}
                className={cn(
                  'border-b last:border-0',
                  // Solid, because the first column slides over the scores.
                  r === active ? 'bg-[color-mix(in_oklab,var(--accent)_60%,var(--card))]' : 'bg-card',
                  r === live && 'font-medium',
                )}
              >
                <th scope="row" className="sticky left-0 z-10 bg-inherit p-2 text-left font-normal">
                  <span className="block font-display text-xl leading-none font-bold">{wildCard(r)}</span>
                  <span className="block max-w-20 truncate text-xs text-muted-foreground">
                    {dealer(game, r).name}
                  </span>
                </th>
                {game.players.map((p, c) => (
                  <ScoreCell
                    key={p.seatId + preferred}
                    preferred={preferred}
                    game={game}
                    round={r}
                    seat={p.seatId}
                    column={c}
                    onScore={(score, cards) => change(setScore(game, r, p.seatId, score, new Date(), cards))}
                    onFocusRound={() => setFocused(r)}
                  />
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2">
              <th scope="row" className="sticky left-0 z-10 bg-card p-2 text-left">
                Total
              </th>
              {game.players.map((p) => (
                <td
                  key={p.seatId}
                  className={cn(
                    'p-2 text-center font-display text-xl font-bold tabular-nums',
                    ahead.includes(p.seatId) && 'text-primary',
                  )}
                >
                  {sum[p.seatId]}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">
        Lowest total after eleven rounds wins. The dealer shown under each wild card deals that round. Press
        Enter to move to the next score.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/scorecard">All score sheets</Link>
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            if (!(await remove(game))) return;
            deleteScorecard(game.id);
            navigate('/scorecard');
          }}
        >
          <Trash2 /> Delete
        </Button>
      </div>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </main>
  );
}
