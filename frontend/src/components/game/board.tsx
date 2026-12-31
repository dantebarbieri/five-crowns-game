import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ListOrdered, ScrollText, Settings2 } from 'lucide-react';
import { LaidMelds, TableView, WildBadge } from '@/components/cards/table-view';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { flyFrom } from '@/lib/motion';
import { PICTURE_MS, TRAVEL_MS, type Settings } from '@/lib/settings';
import { useTableSize } from '@/lib/table-size';
import { describeEvent, isPlaying, roundEvents } from '@/lib/table';
import { cn } from '@/lib/utils';
import type { GameView, PlayerAction } from '@/types';
import { BotTypes } from './bot-types';
import { useFlights } from './flights';
import { PlayerPanel } from './player-panel';
import { RoundResults, ScoreSheet } from './results';
import { useHand, type KeepHand } from './use-hand';

export interface BoardProps {
  /** What the person at this screen may see. */
  view: GameView;
  settings: Settings;
  act: (action: PlayerAction) => void;
  problem?: string | null;
  /** Shown between the wild card and the buttons, such as a clock. */
  status?: ReactNode;
  /** Shown above the table. */
  notice?: ReactNode;
  /** Extra controls, shown in the options dialog. */
  options?: ReactNode;
  /** Shown under the scores of a finished round. */
  between?: ReactNode;
  /** Shown under the final scores. */
  ending?: ReactNode;
  /** A word about a player in place of their position, such as "Offline". */
  seatNotes?: (string | null)[];
  /** The bot in each seat, or null for a person. */
  strategies?: (string | null)[];
  /** Instructions for a lesson, which ends with the round. */
  coach?: (view: GameView) => ReactNode;
  lessonEnd?: (view: GameView) => ReactNode;
  /** The board has the window to itself, so its cards grow to fill it. */
  fill?: boolean;
  /** Deal the cards one by one when a round starts. */
  dealt?: boolean;
  /** Shown instead of a hand when nobody's may be seen. */
  noHand?: ReactNode;
  /** The viewer's own hand is on screen, but a bot plays it. */
  watching?: boolean;
  /** Remembers the arrangement of the hand somewhere else. */
  keep?: KeepHand;
}

const spotRect = (root: HTMLElement | null, spot: string): DOMRect | null => {
  const el = root?.querySelector(`[data-spot="${spot}"]`);
  return (el?.querySelector('.playing-card, .card-slot') ?? el)?.getBoundingClientRect() ?? null;
};

/** The table, the hand and the scores: everything a game looks like, wherever it runs. */
export function Board({
  view,
  settings,
  act: perform,
  problem,
  status,
  notice,
  options,
  between,
  ending,
  seatNotes,
  strategies = [],
  coach,
  lessonEnd,
  fill = false,
  dealt,
  noHand,
  watching,
  keep,
}: BoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<'log' | 'scores' | 'options' | 'melds' | null>(null);
  const discardFrom = useRef<DOMRect | null>(null);
  const { viewer } = view;
  const state = useHand(`${viewer}-${view.round}`, view.hand, view.wild_rank, keep);
  const { fly, layer } = useFlights(view.wild_rank);
  const travelMs = TRAVEL_MS[settings.speed];
  const pictureMs = PICTURE_MS[settings.speed];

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
  }, [view]);

  const act = (action: PlayerAction, key?: string) => {
    if (key) {
      const at = [...(root.current?.querySelectorAll('.hand-card') ?? [])];
      discardFrom.current = at.find((el) => el.getAttribute('data-key') === key)?.getBoundingClientRect() ?? null;
    }
    perform(action);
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

  const canDraw = !watching && view.phase === 'draw' && viewer !== null && view.current_player === viewer;
  const over = !isPlaying(view);
  const events = roundEvents(view);
  const drawnFrom = view.drawn?.source;
  const crowded = view.laid.length > 2;
  const [table, size] = useTableSize(view, fill);
  const meldsButton = view.laid.length > 0 && !over && (
    <Button variant="secondary" size="sm" onClick={() => setSheet('melds')}>
      <span>
        Melds<span className={size.side ? 'sr-only' : 'max-[374px]:sr-only'}> on the table</span> ({view.laid.length})
      </span>
    </Button>
  );

  return (
    <div
      ref={root}
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-2 bg-felt p-2 pb-1 roomy:gap-4 roomy:p-5',
        size.side && !over && 'gap-1 pt-0',
        fill && 'pr-[max(0.5rem,var(--inset-right))] pl-[max(0.5rem,var(--inset-left))]',
      )}
    >
      <header className="flex flex-wrap items-center gap-x-1.5 text-felt-foreground">
        <p className="font-display text-base whitespace-nowrap">
          <span className={cn(status && 'max-[374px]:sr-only')}>Round </span>
          {view.round + 1}
          <span className="text-felt-muted">/{view.num_rounds}</span>
        </p>
        <WildBadge wildRank={view.wild_rank} />
        <div
          className={cn(
            'flex flex-1 items-center gap-2',
            // The last turn goes when there is no space for it. The log has it too.
            size.side && 'max-h-11 flex-wrap content-start overflow-hidden',
          )}
        >
          {status}
          {size.side && meldsButton}
          {size.side && over === false && events.length > 0 && (
            <p className="my-auto line-clamp-2 min-w-0 flex-1 basis-32 text-xs leading-4 text-felt-muted">
              {describeEvent(view, events.at(-1)!)}.
            </p>
          )}
        </div>
        {!coach && (
          <div className="flex">
            <Button variant="ghost" size="icon" aria-label="Turns this round" onClick={() => setSheet('log')}>
              <ScrollText />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Scores" onClick={() => setSheet('scores')}>
              <ListOrdered />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Options" onClick={() => setSheet('options')}>
              <Settings2 />
            </Button>
          </div>
        )}
      </header>

      {problem && (
        <p role="alert" className="rounded-lg bg-[#f3d9d2] px-3 py-2 text-sm text-[#5c1a10]">
          {problem}
        </p>
      )}

      {notice}

      {over ? (
        <div className="mx-auto w-full max-w-4xl flex-1 space-y-4">
          <RoundResults view={view} />
          {coach ? (
            lessonEnd?.(view)
          ) : (
            <>
              <div className="rounded-lg bg-card p-3 text-card-foreground">
                <ScoreSheet view={view} />
                <BotTypes names={view.player_names} strategies={strategies} />
              </div>
              {view.phase === 'round_over' ? between : ending}
            </>
          )}
        </div>
      ) : (
        <div
          ref={table}
          className={cn(
            'mx-auto w-full max-w-[90rem] min-w-0 flex-1 gap-2',
            size.side
              ? 'grid grid-cols-[11rem_minmax(0,1fr)] grid-rows-[auto_auto_1fr] items-start gap-1'
              : 'flex flex-col justify-between',
            size.wide && 'justify-center gap-3',
          )}
        >
          <TableView
            view={view}
            onDraw={
              canDraw
                ? (source) =>
                    act(source === 'deck' ? { type: 'draw_from_deck' } : { type: 'draw_from_pile', pile: source })
                : undefined
            }
            pictureMs={pictureMs}
            size={size}
            notes={seatNotes}
            melds={!size.wide && !size.side && meldsButton}
          />
          {view.laid.length > 0 && (
            <>
              {size.wide && (
                <div data-part="melds" className={cn('grid grid-cols-2 gap-2', crowded && 'lg:grid-cols-3')}>
                  {view.laid.map((laid) => (
                    <LaidMelds
                      key={laid.player}
                      laid={laid}
                      name={view.player_names[laid.player]}
                      wildRank={view.wild_rank}
                      compact={crowded}
                      width={size.meld}
                    />
                  ))}
                </div>
              )}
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
              dealt={!!dealt && view.turns.length === 0 && view.phase === 'draw'}
              travelMs={travelMs}
              pictureMs={pictureMs}
              drawnKey={drawnKey}
              watching={watching}
              coach={coach?.(view)}
              size={size}
            />
          ) : (
            <div data-part="status" className={cn(size.side && 'col-start-2 row-start-2')}>
              {noHand}
            </div>
          )}
        </div>
      )}
      {layer}

      <Dialog open={sheet !== null} onOpenChange={(open) => !open && setSheet(null)}>
        <DialogContent className={cn(sheet === 'scores' && 'sm:max-w-2xl')}>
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
          {sheet === 'scores' && (
            <div className="min-w-0">
              <ScoreSheet view={view} />
              <BotTypes names={view.player_names} strategies={strategies} />
            </div>
          )}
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
