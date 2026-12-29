import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BotOptions, Levels } from '@/components/levels';
import { Button } from '@/components/ui/button';
import { Choice, Input, NativeSelect } from '@/components/ui/field';
import { randomSeed, ruleSet, ruleSets } from '@/lib/engine';
import { caveat, compared, skill } from '@/lib/ratings';
import { setReplay } from '@/lib/saves';
import { cn } from '@/lib/utils';
import { LISTED, Simulation, type Progress } from '@/lib/simulation';
import type { Estimate, SimulationConfig, SimulationSummary, StrategyInfo } from '@/types';
import type { SpeedRow } from '@/worker';

const COMPARE = 'compare';

interface Results extends Progress {
  runs: SimulationConfig[];
}

type Status = 'idle' | 'running' | 'paused' | 'done';

const estimate = (e: Estimate, digits: number, scale = 1) => (
  <>
    {(e.mean * scale).toFixed(digits)}
    <span className="text-muted-foreground"> ±{(e.margin * scale).toFixed(digits)}</span>
  </>
);

/** The difference between two independent batches. */
export function difference(from: Estimate, to: Estimate): Estimate {
  return { mean: to.mean - from.mean, margin: Math.hypot(from.margin, to.margin) };
}

function Comparison({ results }: { results: Results }) {
  const [a, b] = results.summaries;
  const rows: { label: string; note: string; digits: number; pick: (s: SimulationSummary) => Estimate }[] = [
    { label: 'Turns per game', note: 'Everyone together', digits: 1, pick: (s) => s.turns_per_game },
    {
      label: 'Laps until someone goes out',
      note: 'Average over the 11 rounds',
      digits: 2,
      pick: (s) => s.laps_until_out,
    },
    {
      label: 'Points per player per round',
      note: 'Including whoever went out',
      digits: 2,
      pick: (s) => s.points_per_round,
    },
  ];
  return (
    <div className="overflow-x-auto rounded-xl border bg-card p-3 sm:p-4">
      <table className="w-full text-sm tabular-nums">
        <caption className="mb-2 text-left font-display text-xl font-bold">
          {ruleSet(results.runs[0].rules).name} against {ruleSet(results.runs[1].rules).name}
        </caption>
        <thead>
          <tr className="border-b text-right">
            <th scope="col" className="py-2 pr-2 text-left font-medium">
              Measure
            </th>
            {results.runs.map((run) => (
              <th key={run.rules} scope="col" className="px-2 py-2 font-medium">
                {ruleSet(run.rules).name}
              </th>
            ))}
            <th scope="col" className="py-2 pl-2 font-medium">
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, note, digits, pick }) => {
            const change = difference(pick(a), pick(b));
            const clear = Math.abs(change.mean) > change.margin;
            return (
              <tr key={label} className="border-b text-right last:border-0">
                <th scope="row" className="py-2 pr-2 text-left font-medium">
                  {label}
                  <span className="block font-normal text-muted-foreground">{note}</span>
                </th>
                <td className="px-2">{estimate(pick(a), digits)}</td>
                <td className="px-2">{estimate(pick(b), digits)}</td>
                <td className="pl-2">
                  <span className={cn(clear && 'font-semibold')}>
                    {change.mean > 0 ? '+' : ''}
                    {((change.mean / (pick(a).mean || 1)) * 100).toFixed(1)}%
                  </span>
                  <span className="block text-muted-foreground">{clear ? 'Clear difference' : 'Could be chance'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const ratingOf = (run: SimulationConfig, seat: number) =>
  ruleSet(run.rules).strategies.find((s) => s.name === run.strategies[seat])?.rating;

function SeatTable({ run, summary }: { run: SimulationConfig; summary: SimulationSummary }) {
  return (
    <div className="overflow-x-auto rounded-xl border bg-card p-3 sm:p-4">
      <table className="w-full min-w-[34rem] text-sm tabular-nums">
        <caption className="mb-2 text-left">
          <span className="font-display text-xl font-bold">{ruleSet(run.rules).name}</span>
          <span className="block text-muted-foreground">
            {summary.num_games.toLocaleString()} games, {summary.turns_per_game.mean.toFixed(1)} turns each
            {summary.reshuffles > 0 && `, ${summary.reshuffles} reshuffles`}
            {summary.rounds_closed_by_lap_limit > 0 &&
              `, ${summary.rounds_closed_by_lap_limit} rounds hit the 100-lap limit`}
          </span>
        </caption>
        <thead>
          <tr className="border-b text-right">
            <th scope="col" className="py-2 text-left font-medium">
              Bot
            </th>
            <th scope="col" className="px-2 font-medium">
              Rating
            </th>
            <th scope="col" className="px-2 font-medium">
              Wins, %
            </th>
            <th scope="col" className="px-2 font-medium">
              Score
            </th>
            <th scope="col" className="px-2 font-medium">
              Lowest–highest
            </th>
            <th scope="col" className="px-2 font-medium">
              Rounds out
            </th>
            <th scope="col" className="pl-2 font-medium">
              Draws from piles
            </th>
          </tr>
        </thead>
        <tbody>
          {summary.seats.map((seat, i) => (
            <tr key={i} className="border-b text-right last:border-0">
              <th scope="row" className="py-2 text-left font-medium">
                {i + 1}. {run.strategies[i]}
              </th>
              <td className="px-2 text-muted-foreground">{ratingOf(run, i) ?? '—'}</td>
              <td className="px-2">{estimate(seat.win_rate, 1, 100)}</td>
              <td className="px-2">{estimate(seat.score, 1)}</td>
              <td className="px-2">
                {seat.min_score}–{seat.max_score}
              </td>
              <td className="px-2">{seat.went_out.mean.toFixed(2)}</td>
              <td className="pl-2">{(seat.pile_draw_share * 100).toFixed(0)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GameList({ results, onWatch }: { results: Results; onWatch: (run: number, index: number) => void }) {
  const [run, setRun] = useState(0);
  const at = Math.min(run, results.runs.length - 1);
  return (
    <section aria-labelledby="games" className="space-y-3">
      <h2 id="games" className="font-display text-2xl font-bold">
        Games
      </h2>
      <p className="text-sm text-muted-foreground">
        Pick any game to replay it card by card. The first {LISTED} are listed.
      </p>
      {results.runs.length > 1 && (
        <Choice
          label="Rules"
          value={String(at)}
          options={results.runs.map((r, i) => ({ value: String(i), label: ruleSet(r.rules).name }))}
          onChange={(v) => setRun(Number(v))}
        />
      )}
      <ul className="grid grid-cols-1 max-h-96 gap-1.5 overflow-y-auto rounded-xl border bg-card p-2 sm:grid-cols-2">
        {results.rows[at].map((row) => (
          <li key={row.index}>
            <button
              type="button"
              className="flex w-full cursor-pointer items-baseline gap-2 rounded-md px-2 py-1.5 text-left touch:py-3 text-sm tabular-nums hover:bg-accent focus-visible:bg-accent"
              onClick={() => onWatch(at, row.index)}
            >
              <span className="w-10 shrink-0 text-muted-foreground">{row.index + 1}</span>
              <span className="min-w-0 flex-1">
                {row.winners.map((w) => results.runs[at].strategies[w]).join(', ')} won
              </span>
              <span className="shrink-0 text-muted-foreground">{row.scores.join(' ')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BotGuide({ bots, rules, speeds }: { bots: StrategyInfo[]; rules: string[]; speeds: SpeedRow[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {bots.map((bot) => {
        const speed = speeds.find((s) => s.bot === bot.name);
        return (
          <li key={bot.name} className="rounded-xl border bg-card">
            <details className="group">
              <summary className="cursor-pointer p-4">
                <span className="font-display text-xl font-bold">{bot.name}</span>
                <span className="ml-2 text-sm font-medium">{skill(bot.name, rules)}</span>
                {caveat(bot.name) && <span className="mt-1 block text-sm">{caveat(bot.name)}</span>}
                <span className="mt-1 block text-sm">{bot.summary}</span>
                {speed && (
                  <span className="mt-1 block text-sm text-muted-foreground tabular-nums">
                    {Math.round(speed.games_per_second).toLocaleString()} games a second, {speed.turn_us.toFixed(1)} µs
                    a turn
                  </span>
                )}
              </summary>
              <dl className="space-y-2 border-t p-4 text-sm">
                {[
                  ...rules.flatMap((id) => {
                    const info = ruleSet(id).strategies.find((s) => s.name === bot.name);
                    return info
                      ? [
                          [
                            `Strength, ${ruleSet(id).name}`,
                            [`${skill(bot.name, id)}.`, compared(info), caveat(bot.name)].join(' '),
                          ],
                        ]
                      : [];
                  }),
                  ['Drawing', bot.drawing],
                  ['Discarding', bot.discarding],
                  ['Good at', bot.strengths.join(' ')],
                  ['Weak at', bot.weaknesses.join(' ')],
                ].map(([term, text]) => (
                  <div key={term}>
                    <dt className="font-medium">{term}</dt>
                    <dd className="text-muted-foreground">{text}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export default function SimulatorRoute() {
  const navigate = useNavigate();
  const [rules, setRules] = useState(COMPARE);
  const [bots, setBots] = useState(['Actuary', 'Warden', 'Booker', 'Greedy']);
  const [games, setGames] = useState('1000');
  const [seed, setSeed] = useState(() => String(randomSeed() % 1_000_000));
  const [status, setStatus] = useState<Status>('idle');
  const [results, setResults] = useState<Results | null>(null);
  const [speeds, setSpeeds] = useState<SpeedRow[]>([]);
  const [timing, setTiming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const simulation = useRef<Simulation | null>(null);

  // A bot is offered only if it plays every rule set in the run.
  const chosen = rules === COMPARE ? ruleSets().map((r) => r.id) : [rules];
  const roster = useMemo(() => {
    const sets = chosen.map(ruleSet);
    return sets[0].strategies.filter((s) => sets.every((set) => set.strategies.some((t) => t.name === s.name)));
  }, [rules]);
  const lineup = bots.map((b) => (roster.some((s) => s.name === b) ? b : 'Actuary'));

  useEffect(() => {
    const stop = () => {
      setStatus('done');
      setTiming(false);
    };
    const running = new Simulation({
      onProgress: (progress) => {
        setResults((now) => now && { ...now, ...progress });
        if (progress.finished) setStatus('done');
      },
      onGame: (text) => {
        setReplay(text);
        navigate('/replay');
      },
      onSpeed: (rows, finished) => {
        setSpeeds([...rows]);
        if (finished) setTiming(false);
      },
      onError: (message) => {
        setProblem(message);
        stop();
      },
    });
    simulation.current = running;
    return () => running.close();
  }, [navigate]);

  const count = Math.round(Number(games));
  const valid = count >= 1 && count <= 200_000 && /^\d{1,15}$/.test(seed);

  const start = () => {
    const runs = chosen.map((id) => ({ rules: id, strategies: lineup, num_games: count, base_seed: Number(seed) }));
    setProblem(null);
    setResults({ runs, summaries: [], rows: runs.map(() => []), elapsed: 0, finished: false });
    setStatus('running');
    simulation.current?.start(runs);
  };
  const busy = status === 'running' || status === 'paused';
  const done = results?.summaries.reduce((n, s) => n + s.num_games, 0) ?? 0;
  const total = results ? results.runs.reduce((n, r) => n + r.num_games, 0) : 0;
  const ready =
    results !== null &&
    results.summaries.length === results.runs.length &&
    results.summaries.every((s) => s.num_games > 0);

  return (
    <main className="mx-auto max-w-6xl space-y-10 gutter py-6">
      <section className="space-y-5" aria-labelledby="simulator">
        <div>
          <h1 id="simulator" className="font-display text-4xl font-bold">
            Simulator
          </h1>
          <p className="mt-1 max-w-prose text-muted-foreground">
            Bots play full games on your device. The ± figures are 95% confidence intervals: more games make them
            narrower.
          </p>
        </div>
        <Choice
          label="Rules"
          value={rules}
          options={[
            { value: COMPARE, label: 'Compare both' },
            ...ruleSets().map((r) => ({ value: r.id, label: r.name })),
          ]}
          onChange={setRules}
        />
        {rules !== 'aunt_janet' && (
          <p className="text-sm text-muted-foreground">
            Purist only plays Aunt Janet’s Rules, so it is not offered here.
          </p>
        )}
        <fieldset disabled={busy}>
          <legend className="mb-1.5 text-sm font-medium">Bots</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {lineup.map((bot, i) => (
              <div key={i} className="flex gap-1">
                <NativeSelect
                  aria-label={`Bot ${i + 1}`}
                  value={bot}
                  onChange={(e) => setBots(lineup.map((b, at) => (at === i ? e.target.value : b)))}
                >
                  <BotOptions bots={roster} rules={chosen} />
                </NativeSelect>
                {lineup.length > 2 && (
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    aria-label={`Remove bot ${i + 1}`}
                    onClick={() => setBots(lineup.filter((_, at) => at !== i))}
                  >
                    <Minus />
                  </Button>
                )}
              </div>
            ))}
            {lineup.length < 7 && (
              <Button variant="outline" className="h-10 touch:h-11" onClick={() => setBots([...lineup, 'Greedy'])}>
                <Plus aria-hidden /> Add a bot
              </Button>
            )}
          </div>
          <Button variant="link" className="px-0" onClick={() => setBots(lineup.map(() => lineup[0]))}>
            Make every seat {lineup[0]}
          </Button>
        </fieldset>
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-32 text-sm font-medium">
            Games{rules === COMPARE && ' per rule set'}
            <Input
              className="mt-1"
              type="number"
              inputMode="numeric"
              min={1}
              max={200000}
              value={games}
              disabled={busy}
              onChange={(e) => setGames(e.target.value)}
            />
          </label>
          <label className="w-36 text-sm font-medium">
            Seed
            <Input
              className="mt-1"
              inputMode="numeric"
              value={seed}
              disabled={busy}
              onChange={(e) => setSeed(e.target.value)}
            />
          </label>
          {!busy && (
            <Button size="lg" data-focus-home disabled={!valid || timing} onClick={start}>
              <Play aria-hidden /> Run
            </Button>
          )}
          {busy && (
            <>
              <Button
                size="lg"
                data-focus-home
                onClick={() => {
                  simulation.current?.control(status === 'paused' ? 'resume' : 'pause');
                  setStatus(status === 'paused' ? 'running' : 'paused');
                }}
              >
                {status === 'paused' ? <Play aria-hidden /> : <Pause aria-hidden />}{' '}
                {status === 'paused' ? 'Resume' : 'Pause'}
              </Button>
              <Button size="lg" variant="outline" onClick={() => simulation.current?.control('stop')}>
                <Square aria-hidden /> Stop
              </Button>
            </>
          )}
        </div>
        {!valid && (
          <p role="alert" className="text-sm text-destructive">
            Enter 1 to 200,000 games and a whole-number seed.
          </p>
        )}
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
      </section>

      {results && (
        <section aria-label="Results" className="space-y-5">
          <div>
            <progress
              className="h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
              max={total}
              value={done}
              aria-label="Games played"
            />
            <p className="text-sm text-muted-foreground tabular-nums">
              {done.toLocaleString()} of {total.toLocaleString()} games
              {results.elapsed > 0 && `, ${Math.round(done / (results.elapsed / 1000)).toLocaleString()} a second`}
              {status === 'paused' && ', paused'}
              {status === 'done' && done < total && ', stopped early'}
            </p>
          </div>
          {ready && results.runs.length > 1 && <Comparison results={results} />}
          {ready &&
            results.runs.map((run, i) => <SeatTable key={run.rules} run={run} summary={results.summaries[i]} />)}
          {ready && (
            <p className="text-sm text-muted-foreground">
              Every game seats the bots in a new random order, so nobody always plays after the same bot.
            </p>
          )}
          {ready && <GameList results={results} onWatch={(run, index) => simulation.current?.game(run, index)} />}
        </section>
      )}

      <section aria-labelledby="bots" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="bots" className="font-display text-2xl font-bold">
            The bots
          </h2>
          <Button
            variant="outline"
            disabled={busy || timing}
            onClick={() => {
              setSpeeds([]);
              setTiming(true);
              simulation.current?.measure(chosen.at(-1)!, 4);
            }}
          >
            {timing ? 'Measuring…' : 'Measure their speed here'}
          </Button>
        </div>
        <Levels />
        <BotGuide bots={ruleSet(chosen.at(-1)!).strategies} rules={chosen} speeds={speeds} />
      </section>
    </main>
  );
}
