import { NextBand } from '@/components/bars';
import { useCallback, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { rankName } from '@/lib/cards';
import { errorText, type LocalGame } from '@/lib/engine';
import { BOT_DELAY, type Settings } from '@/lib/settings';
import { isPlaying } from '@/lib/table';
import type { GameView } from '@/types';
import { Board } from './board';
import { botsOf, closeBubble } from './bot-badge';
import { WhatIfButton } from './what-if';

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
  fill?: boolean;
}

/** One game on one device: people, bots or both. */
export function GameBoard({ game, settings, onChange, ending, ...rest }: GameBoardProps) {
  const people = useMemo(() => game.seats.flatMap((s, i) => (s.strategy === null ? [i] : [])), [game]);
  const bots = useMemo(() => botsOf(game.seats), [game]);
  const [version, bump] = useReducer((n: number) => n + 1, 0);
  /** Whose hand may be on screen. With several people, nobody's until they say so. */
  const [holder, setHolder] = useState<number | null>(people.length === 1 ? people[0] : null);
  const [problem, setProblem] = useState<string | null>(null);

  const table = useMemo(() => game.view(null), [game, version]);
  const playing = isPlaying(table);
  const turn = playing ? table.current_player : null;
  const handOver = turn !== null && people.includes(turn) && turn !== holder;
  const viewer = handOver ? null : holder;
  useEffect(() => {
    if (handOver) closeBubble();
  }, [handOver]);
  const view = useMemo(() => game.view(viewer), [game, version, viewer]);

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

  return (
    <>
      <Board
        {...rest}
        view={view}
        bots={bots}
        settings={settings}
        act={(action) => run(() => game.act(action))}
        problem={problem}
        dealt={people.length === 1}
        noHand={
          <p className="py-8 text-center text-sm text-felt-foreground">
            {view.player_names[view.current_player]} is playing. Hands stay hidden until the next person takes the
            device.
          </p>
        }
        ending={
          <>
            <WhatIfButton view={view} people={people} instant={settings.speed === 'instant'} />
            {ending}
          </>
        }
        between={
          <NextBand>
            <Button
              size="lg"
              className="min-w-0 flex-1 bg-[#f0bd4e] px-3 font-semibold whitespace-normal text-[#3a2500] hover:bg-[#f7cd6d] sm:flex-none sm:px-6"
              onClick={() => {
                if (people.length > 1) setHolder(null);
                run(() => game.act({ type: 'continue_to_next_round' }));
              }}
            >
              Deal round {view.round + 2}: {rankName(view.wild_rank + 1)}s wild
            </Button>
            <WhatIfButton view={view} people={people} instant={settings.speed === 'instant'} />
          </NextBand>
        }
      />

      {handOver && turn !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hand-over"
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-felt-edge pt-[max(1.5rem,var(--inset-top))] pr-[max(1.5rem,var(--inset-right))] pb-[max(1.5rem,var(--inset-bottom))] pl-[max(1.5rem,var(--inset-left))] text-center text-felt-foreground"
        >
          <div className="max-w-full min-w-0 space-y-5">
            <h2 id="hand-over" className="font-display text-4xl font-bold text-balance wrap-anywhere">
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
    </>
  );
}

function playBots(game: LocalGame): void {
  while (game.botAct()) {
    // Runs until a person must act or the round ends.
  }
}
