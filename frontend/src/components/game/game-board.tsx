import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { ListOrdered, ScrollText, Settings2 } from 'lucide-react';
import { LaidMelds, TableView, WildBadge } from '@/components/cards/table-view';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { errorText, type LocalGame } from '@/lib/engine';
import { flyFrom } from '@/lib/motion';
import { BOT_DELAY, PICTURE_MS, TRAVEL_MS, type Settings } from '@/lib/settings';
import { describeEvent, isPlaying, roundEvents } from '@/lib/table';
import { rankName } from '@/lib/cards';
import { cn } from '@/lib/utils';
import type { GameView, PlayerAction } from '@/types';
import { useFlights } from './flights';
import { PlayerPanel } from './player-panel';
import { RoundResults, ScoreSheet } from './results';
import { useHand } from './use-hand';

export interface GameBoardProps {
  game: LocalGame;
  settings: Settings;
  /** Called after every move, for saving. */
  onChange?: () => void;
  /** Extra controls, shown in the options dialog. */
  options?: ReactNode;
  /** Shown under the final scores. */
  ending?: ReactNode;
  /** Instructions for a lesson, which ends with the round. */
  coach?: (view: GameView) => ReactNode;
  lessonEnd?: (view: GameView) => ReactNode;
  roomy?: boolean;
}

const spotRect = (root: HTMLElement | null, spot: string): DOMRect | null => {
  const el = root?.querySelector(`[data-spot="${spot}"]`);
  return (el?.querySelector('.playing-card, .card-slot') ?? el)?.getBoundingClientRect() ?? null;
};

/** One game on one device: people, bots or both. */
export function GameBoard({ game, settings, onChange, options, ending, coach, lessonEnd, roomy }: GameBoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const people = useMemo(() => game.seats.flatMap((s, i) => (s.strategy === null ? [i] : [])), [game]);
  const [version, bump] = useReducer((n: number) => n + 1, 0);
  /** Whose hand may be on screen. With several people, nobody's until they say so. */
  const [holder, setHolder] = useState<number | null>(people.length === 1 ? people[0] : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'log' | 'scores' | 'options' | 'melds' | null>(null);
  const discardFrom = useRef<DOMRect | null>(null);

  const table = useMemo(() => game.view(null), [game, version]);
  const playing = isPlaying(table);
  const turn = playing ? table.current_player : null;
  const handOver = turn !== null && people.includes(turn) && turn !== holder;
  const viewer = handOver ? null : holder;
  const view = useMemo(() => game.view(viewer), [game, version, viewer]);
  const state = useHand(`${viewer}-${view.round}`, view.hand, view.wild_rank);
  const { fly, layer } = useFlights(view.wild_rank);

  const travelMs = TRAVEL_MS[settings.speed];
  const pictureMs = PICTURE_MS[settings.speed];

  const run = useCallback(
    (move: () => void) => {
      try {
        move();
        setProblem(null);
      } catch (error) {
        setProblem(errorText(error));
      }
      onChange?.();
      bump();
    },
    [onChange],
  );

  const botTurn = turn !== null && !people.includes(turn);
  useEffect(() => {
    if (!botTurn || problem) return;
    const delay = BOT_DELAY[settings.speed];
    const timer = setTimeout(() => run(() => (delay > 0 ? game.botAct() : playBots(game))), delay);
    return () => clearTimeout(timer);
  }, [botTurn, version, settings.speed, game, run, problem]);

  // Show each card moving between piles and players.
  const before = useRef({ turns: view.turns.length, phase: view.phase, round: view.round });
  useLayoutEffect(() => {
    const old = before.current;
    before.current = { turns: view.turns.length, phase: view.phase, round: view.round };
    if (old.round !== view.round || settings.speed === 'instant') return;
    if (view.phase === 'discard' && old.phase === 'draw' && view.drawn && view.current_player !== viewer) {
      const { source, card } = view.drawn;
      const shared = view.pile_owners[0] === null;
      const from = spotRect(root.current, source.from === 'deck' ? 'deck' : `pile-${shared ? 0 : source.pile}`);
      const to = spotRect(root.current, `seat-${view.current_player}`);
      if (from && to) fly({ card, from, to, ms: travelMs });
    }
    const last = view.turns.at(-1);
    if (view.turns.length > old.turns && last) {
      const top = root.current?.querySelector(`[data-spot="pile-${last.discard_pile}"] .playing-card`);
      const from = discardFrom.current ?? spotRect(root.current, `seat-${last.player}`);
      if (from && top instanceof HTMLElement) flyFrom(top, from, { duration: travelMs, turn: 6 });
    }
    discardFrom.current = null;
  }, [version]);

  const act = (action: PlayerAction, key?: string) => {
    if (key) {
      const at = [...(root.current?.querySelectorAll('.hand-card') ?? [])];
      discardFrom.current = at.find((el) => el.getAttribute('data-key') === key)?.getBoundingClientRect() ?? null;
    }
    run(() => game.act(action));
  };

  const drawnKey = useMemo(() => {
    if (view.phase !== 'discard' || view.current_player !== viewer || !view.drawn) return null;
    const card = view.drawn.card;
    return (
      state.hand
        .flatMap((g) => g.cards)
        .filter((c) => c.card === card)
        .at(-1)?.key ?? null
    );
  }, [view, viewer, state.hand]);

  const canDraw = view.phase === 'draw' && viewer !== null && view.current_player === viewer;
  const over = !playing;
  const events = roundEvents(view);
  const drawnFrom = view.drawn?.source;
  const crowded = view.laid.length > 2;

  return (
    <div ref={root} className="flex flex-1 flex-col gap-2 bg-felt p-2 sm:gap-4 sm:p-5">
      <header className="flex items-center gap-1.5 text-felt-foreground">
        <p className="font-display text-base whitespace-nowrap">
          Round {view.round + 1}
          <span className="text-felt-muted">/{view.num_rounds}</span>
        </p>
        <WildBadge wildRank={view.wild_rank} />
        <div className="flex-1" />
        {!coach && (
          <>
            <Button variant="ghost" size="icon" aria-label="Turns this round" onClick={() => setSheet('log')}>
              <ScrollText />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Scores" onClick={() => setSheet('scores')}>
              <ListOrdered />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Options" onClick={() => setSheet('options')}>
              <Settings2 />
            </Button>
          </>
        )}
      </header>

      {problem && (
        <p role="alert" className="rounded-lg bg-[#f3d9d2] px-3 py-2 text-sm text-[#5c1a10]">
          {problem}
        </p>
      )}

      {over ? (
        <div className="mx-auto w-full max-w-4xl flex-1 space-y-4">
          <RoundResults view={view} />
          {coach ? (
            lessonEnd?.(view)
          ) : (
            <>
              <div className="rounded-lg bg-card p-3 text-card-foreground">
                <ScoreSheet view={view} />
              </div>
              {view.phase === 'round_over' ? (
                <Button
                  size="lg"
                  className="sticky bottom-2 w-full bg-[#f0bd4e] font-semibold text-[#3a2500] shadow-lg hover:bg-[#f7cd6d] sm:w-auto"
                  onClick={() => {
                    if (people.length > 1) setHolder(null);
                    act({ type: 'continue_to_next_round' });
                  }}
                >
                  Deal round {view.round + 2}: {rankName(view.wild_rank + 1)}s wild
                </Button>
              ) : (
                ending
              )}
            </>
          )}
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-2 sm:justify-center sm:gap-3">
          <TableView
            view={view}
            onDraw={
              canDraw
                ? (source) =>
                    act(source === 'deck' ? { type: 'draw_from_deck' } : { type: 'draw_from_pile', pile: source })
                : undefined
            }
            pictureMs={pictureMs}
            roomy={roomy}
            compact={crowded}
          />
          {view.laid.length > 0 && (
            <>
              <Button variant="secondary" size="sm" className="self-center sm:hidden" onClick={() => setSheet('melds')}>
                Melds on the table ({view.laid.length})
              </Button>
              <div className={cn('grid gap-2 max-sm:hidden sm:grid-cols-2', crowded && 'lg:grid-cols-3')}>
                {view.laid.map((laid) => (
                  <LaidMelds
                    key={laid.player}
                    laid={laid}
                    name={view.player_names[laid.player]}
                    wildRank={view.wild_rank}
                    compact={crowded}
                  />
                ))}
              </div>
            </>
          )}
          {viewer !== null ? (
            <PlayerPanel
              key={`${viewer}-${view.round}`}
              view={view}
              state={state}
              hints={settings.hints}
              onAct={act}
              origin={() => spotRect(root.current, drawnFrom?.from === 'pile' ? `pile-${drawnFrom.pile}` : 'deck')}
              dealt={view.turns.length === 0 && view.phase === 'draw' && people.length === 1}
              travelMs={travelMs}
              pictureMs={pictureMs}
              drawnKey={drawnKey}
              coach={coach?.(view)}
              maxCardWidth={crowded ? 84 : undefined}
            />
          ) : (
            <p className="py-8 text-center text-sm text-felt-foreground">
              {view.player_names[view.current_player]} is playing. Hands stay hidden until the next person takes the
              device.
            </p>
          )}
        </div>
      )}
      {layer}

      {handOver && turn !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hand-over"
          className="fixed inset-0 z-50 grid place-items-center bg-felt-edge p-6 text-center text-felt-foreground"
        >
          <div className="space-y-5">
            <h2 id="hand-over" className="font-display text-4xl font-bold text-balance">
              Pass the device to {table.player_names[turn]}
            </h2>
            <p>Everyone else, look away.</p>
            <Button
              autoFocus
              size="lg"
              className="bg-[#f0bd4e] font-semibold text-[#3a2500] hover:bg-[#f7cd6d]"
              onClick={() => setHolder(turn)}
            >
              I’m {table.player_names[turn]}. Show my cards
            </Button>
          </div>
        </div>
      )}

      <Dialog open={sheet !== null} onOpenChange={(open) => !open && setSheet(null)}>
        <DialogContent className={cn('max-h-[85dvh] overflow-y-auto', sheet === 'scores' && 'sm:max-w-2xl')}>
          <DialogHeader>
            <DialogTitle>
              {
                { log: 'Turns this round', scores: 'Scores', options: 'Options', melds: 'Melds on the table' }[
                  sheet ?? 'log'
                ]
              }
            </DialogTitle>
            <DialogDescription className={cn(sheet === 'options' && 'sr-only')}>
              {
                {
                  log: 'Everything that happened in the open, newest first.',
                  scores: 'The lowest total after 11 rounds wins.',
                  options: 'Game options',
                  melds: 'Leftover cards are shown when the round is scored.',
                }[sheet ?? 'log']
              }
            </DialogDescription>
          </DialogHeader>
          {sheet === 'log' && (
            <ol className="space-y-1.5 text-sm">
              {events.length === 0 && <li>No turns yet.</li>}
              {[...events].reverse().map((event) => (
                <li key={event.key}>{describeEvent(view, event)}.</li>
              ))}
            </ol>
          )}
          {sheet === 'scores' && <ScoreSheet view={view} />}
          {sheet === 'options' && options}
          {sheet === 'melds' && (
            <div className="space-y-2 rounded-lg bg-felt p-2">
              {view.laid.map((laid) => (
                <LaidMelds
                  key={laid.player}
                  laid={laid}
                  name={view.player_names[laid.player]}
                  wildRank={view.wild_rank}
                />
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function playBots(game: LocalGame): void {
  while (game.botAct()) {
    // Runs until a person must act or the round ends.
  }
}
