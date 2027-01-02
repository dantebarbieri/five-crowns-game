import { useEffect, useMemo, useState } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { HandView } from '@/components/cards/hand-view';
import { CardChip, MeldCards, TableView, WildBadge } from '@/components/cards/table-view';
import { BotBadge, botsOf, type SeatBot } from '@/components/game/bot-badge';
import { BotTypes } from '@/components/game/bot-types';
import { RoundResults, ScoreSheet } from '@/components/game/results';
import { GameReview } from '@/components/game/review';
import { Insights, type Focus } from '@/components/game/insights';
import { ImportSave } from '@/components/import-save';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/field';
import { errorText, Replay, ruleSet } from '@/lib/engine';
import { applyLayout, handFromCards } from '@/lib/hand';
import { clearReplay, getReplay, listGames, setReplay } from '@/lib/saves';
import { describeEvent, isPlaying, possessive, roundEvents } from '@/lib/table';
import type { GameView, HandAnalysis } from '@/types';

const NOTHING: ReadonlySet<string> = new Set();
const STEP_MS = { slow: 1800, normal: 900, fast: 350 } as const;

function points(n: number): string {
  return n === 1 ? '1 point' : `${n} points`;
}

function Verdict({ view, item }: { view: GameView; item: HandAnalysis }) {
  const wild = view.wild_rank;
  const name = view.player_names[item.player];
  if (item.discard === null) {
    return (
      <p>
        Best arrangement: {item.layout.points === 0 ? 'every card melds' : `${points(item.layout.points)} left over`}.
      </p>
    );
  }
  const { chosen } = item;
  if (chosen?.discard === item.discard) {
    return (
      <p>
        {name} discarded <CardChip card={item.discard} wildRank={wild} />, the best discard for points left:{' '}
        {points(chosen.points)}.
      </p>
    );
  }
  return (
    <p>
      Fewest points left now: discard <CardChip card={item.discard} wildRank={wild} /> to leave{' '}
      {points(item.layout.points)}.{' '}
      {chosen && (
        <>
          {name} discarded <CardChip card={chosen.discard} wildRank={wild} />, which{' '}
          {chosen.points === item.layout.points ? 'leaves the same' : `leaves ${points(chosen.points)}`}.
        </>
      )}
    </p>
  );
}

function OwnHand({ view, item }: { view: GameView; item: HandAnalysis }) {
  const layout =
    item.discard === null ? item.layout : { ...item.layout, leftover: [...item.layout.leftover, item.discard] };
  return (
    <section
      aria-label={`${possessive(view.player_names[item.player])} hand`}
      className="space-y-1 text-felt-foreground"
    >
      <div className="text-center text-sm">
        <Verdict view={view} item={item} />
      </div>
      <HandView
        hand={applyLayout(handFromCards(item.hand), layout)}
        wildRank={view.wild_rank}
        selected={NOTHING}
        onSelect={() => {}}
        onChange={() => {}}
        readOnly
        travelMs={0}
        label={`${possessive(view.player_names[item.player])} hand, in the solver’s arrangement`}
      />
    </section>
  );
}

function OpenHand({ view, item, bot }: { view: GameView; item: HandAnalysis; bot: SeatBot | null }) {
  const name = view.player_names[item.player];
  const active = view.current_player === item.player;
  return (
    <section
      className={`space-y-2 rounded-lg bg-black/15 p-2.5 text-felt-foreground ${active ? 'ring-2 ring-[#f0bd4e]' : ''}`}
    >
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 text-sm font-semibold wrap-anywhere">
          {name}
          {active && <span className="font-normal text-felt-muted"> is playing</span>}
        </h3>
        {bot && <BotBadge name={name} bot={bot} rules={view.rules} />}
      </div>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        {item.layout.melds.map((meld, i) => (
          <MeldCards key={i} cards={meld.cards} wildRank={view.wild_rank} width={42} />
        ))}
        {item.layout.leftover.length > 0 && (
          <MeldCards cards={item.layout.leftover} wildRank={view.wild_rank} width={42} />
        )}
        {item.discard && <MeldCards cards={[item.discard]} wildRank={view.wild_rank} width={42} />}
      </div>
      <div className="text-sm">
        <Verdict view={view} item={item} />
      </div>
    </section>
  );
}

/** `bots` has what a save leaves out: seats that a bot took over. */
export function ReplayViewer({
  text,
  bots: given,
  ownSeat,
}: {
  text: string;
  bots?: (SeatBot | null)[];
  ownSeat?: number;
}) {
  const replay = useMemo(() => new Replay(text), [text]);
  const { actions, rounds, seats, rules } = replay.info;
  const bots = given ?? botsOf(seats);
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<keyof typeof STEP_MS>('normal');
  const { view, analysis } = useMemo(() => replay.frame(index, viewer), [replay, index, viewer]);

  useEffect(() => {
    if (!playing) return;
    if (index >= actions) return setPlaying(false);
    const timer = setTimeout(() => setIndex(index + 1), STEP_MS[speed]);
    return () => clearTimeout(timer);
  }, [playing, index, actions, speed]);

  const go = (to: number) => {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(actions, to)));
  };
  const event = roundEvents(view).at(-1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1 text-sm font-medium sm:flex-none">
          See the game as
          <NativeSelect
            className="mt-1"
            value={viewer ?? ''}
            onChange={(e) => { setFocus(null); setViewer(e.target.value === '' ? null : Number(e.target.value)); }}
          >
            <option value="">All hands open</option>
            {seats.map((seat, i) => (
              <option key={i} value={i}>
                {seat.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm font-medium">
          Round
          <NativeSelect className="mt-1" value={view.round} onChange={(e) => go(rounds[Number(e.target.value)])}>
            {rounds.map((_, i) => (
              <option key={i} value={i}>
                {i + 1}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm font-medium">
          Speed
          <NativeSelect
            className="mt-1"
            value={speed}
            onChange={(e) => setSpeed(e.target.value as keyof typeof STEP_MS)}
          >
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </NativeSelect>
        </label>
        <p className="text-sm text-muted-foreground">{ruleSet(rules).name}</p>
        {replay.info.finished && (
          <GameReview
            names={seats.map((s) => s.name)}
            source={text}
            onOpen={() => setPlaying(false)}
            initial={viewer ?? ownSeat ?? 0}
            jump={(index, selected) => {
              setFocus(selected);
              setViewer(selected.seat);
              go(index);
            }}
          />
        )}
      </div>

      <div className="sticky top-(--inset-top) z-30 flex flex-wrap items-center gap-1 rounded-lg border bg-card p-1.5 shadow-sm [&_button]:touch:size-[44px]">
        <Button variant="ghost" size="icon" aria-label="Start" onClick={() => go(0)}>
          <ChevronFirst />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Step back" disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          aria-label={playing ? 'Pause' : 'Play'}
          disabled={index >= actions}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <Pause /> : <Play />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Step forward"
          disabled={index >= actions}
          onClick={() => go(index + 1)}
        >
          <ChevronRight />
        </Button>
        <Button variant="ghost" size="icon" aria-label="End" onClick={() => go(actions)}>
          <ChevronLast />
        </Button>
        <input
          type="range"
          min={0}
          max={actions}
          value={index}
          aria-label="Position in the game"
          aria-valuetext={`Move ${index} of ${actions}`}
          className="mx-1 min-w-0 flex-1 accent-primary touch:h-11 max-sm:order-last max-sm:basis-[calc(100%-0.5rem)]"
          onChange={(e) => go(Number(e.target.value))}
        />
        <span className="font-display min-w-16 text-right max-sm:ml-auto max-sm:pr-1 text-base tabular-nums">
          {index}/{actions}
        </span>
      </div>

      {focus && <Insights focus={focus} position={index} name={seats[focus.seat].name} go={go} close={() => setFocus(null)} />}
      <div className="space-y-4 rounded-xl bg-felt p-2 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-felt-foreground">
          <p className="text-sm" aria-live="polite">
            {event && isPlaying(view) ? `${describeEvent(view, event)}.` : `Round ${view.round + 1}`}
          </p>
          <WildBadge wildRank={view.wild_rank} />
        </div>
        {isPlaying(view) ? (
          <>
            <TableView view={view} bots={bots} pictureMs={speed === 'fast' ? 300 : 760} />
            {viewer === null ? (
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {analysis.map((item) => (
                  <OpenHand key={item.player} view={view} item={item} bot={bots[item.player]} />
                ))}
              </div>
            ) : (
              analysis.map((item) => <OwnHand key={item.player} view={view} item={item} />)
            )}
          </>
        ) : (
          <RoundResults view={view} bots={bots} />
        )}
      </div>
      <details className="rounded-lg border bg-card p-3 touch:py-0">
        <summary className="cursor-pointer font-medium touch:py-3">Scores so far</summary>
        <ScoreSheet view={view} />
        <BotTypes view={view} bots={bots} />
      </details>
    </div>
  );
}

export default function ReplayRoute() {
  const [text, setText] = useState(getReplay);
  const navigate = useNavigate();
  const finished = useMemo(() => listGames().filter((g) => g.info.finished), []);
  const open = (next: string) => {
    setReplay(next);
    setText(next);
  };
  const problem = useMemo(() => {
    if (!text) return null;
    try {
      new Replay(text);
      return null;
    } catch (error) {
      return errorText(error);
    }
  }, [text]);

  return (
    <main className="mx-auto max-w-5xl space-y-6 gutter py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-bold">{text ? 'Replay' : 'Replays'}</h1>
        {text && (
          <Button
            variant="outline"
            onClick={() => {
              clearReplay();
              setText(null);
            }}
          >
            Choose another game
          </Button>
        )}
      </div>
      {problem && <p role="alert">This game cannot be replayed: {problem}</p>}
      {text && !problem && <ReplayViewer key={text} text={text} />}
      {!text && (
        <div className="space-y-4">
          <p className="max-w-prose text-muted-foreground">
            Step through a finished game from one player’s side or with every hand open. The solver shows which discard
            leaves the fewest points at that moment, which is not always the best play for the round.
          </p>
          <ul className="space-y-2">
            {finished.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => open(g.text)}
                  className="w-full cursor-pointer rounded-lg border bg-card p-3 text-left hover:border-ring"
                >
                  <span className="block font-medium">
                    {g.info.seats.map((s, i) => `${s.name} ${g.info.totals[i]}`).join(', ')}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {ruleSet(g.info.rules).name}, {new Date(g.updated).toLocaleDateString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {finished.length === 0 && (
            <p className="rounded-lg border border-dashed p-4 text-sm">
              Finish a game, run a simulation or import a save to watch it here.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <ImportSave label="Open a save file" onOpen={open} />
            <Button variant="outline" onClick={() => navigate('/simulator')}>
              Simulate some games
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Opening a save shows every hidden card, even in a game you have not finished.
          </p>
        </div>
      )}
    </main>
  );
}
