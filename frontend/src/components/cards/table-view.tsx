import type { GameView, LaidHand } from '@/types';
import { cardName, meldName, rankName } from '@/lib/cards';
import { cn } from '@/lib/utils';
import { PlayingCard } from './playing-card';

export function WildBadge({ wildRank }: { wildRank: number }) {
  return (
    <p className="font-display rounded-md bg-[#ffe9ad] px-2 py-0.5 text-base font-bold text-[#4a2d00]">
      {rankName(wildRank)[0].toUpperCase() + rankName(wildRank).slice(1)}s are wild
    </p>
  );
}

/** A face-up pile. Shows only its top card, with the depth beneath it. */
export function Pile({
  cards,
  label,
  wildRank,
  width,
  target,
  disabled,
  onPick,
}: {
  cards: string[];
  label: string;
  wildRank: number;
  width: number;
  target?: boolean;
  disabled?: boolean;
  onPick?: () => void;
}) {
  const top = cards.at(-1);
  if (top === undefined) {
    return (
      <div
        role="img"
        aria-label={`${label}, empty`}
        className="card-slot font-display grid shrink-0 place-items-center text-sm text-felt-muted"
        style={{ width }}
      >
        Empty
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={!target}
      aria-label={`${label}: ${cardName(top, wildRank)}, ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`}
      className="relative rounded-md outline-none focus-visible:ring-4 focus-visible:ring-[#9fd8ff] enabled:cursor-pointer enabled:transition-transform enabled:hover:-translate-y-1 motion-reduce:enabled:hover:translate-y-0"
    >
      {cards.length > 1 && (
        <span
          aria-hidden
          className="absolute inset-0 translate-x-[3px] translate-y-[3px] rounded-md bg-[#d9d2bd] shadow"
        />
      )}
      <PlayingCard card={top} wildRank={wildRank} width={width} target={target} disabled={disabled} decorative />
    </button>
  );
}

export function Deck({
  count,
  width,
  target,
  onPick,
}: {
  count: number;
  width: number;
  target?: boolean;
  onPick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={!target}
      aria-label={`Deck, ${count} cards left`}
      className="relative rounded-md outline-none focus-visible:ring-4 focus-visible:ring-[#9fd8ff] enabled:cursor-pointer"
    >
      <span aria-hidden className="absolute inset-0 translate-x-[5px] translate-y-[5px] rounded-md bg-[#d9d2bd] shadow" />
      <span aria-hidden className="absolute inset-0 translate-x-[2.5px] translate-y-[2.5px] rounded-md bg-[#efe9d6] shadow" />
      <PlayingCard card={null} width={width} target={target} decorative />
    </button>
  );
}

function Seat({
  view,
  player,
  pile,
  cardWidth,
}: {
  view: GameView;
  player: number;
  pile: number | null;
  cardWidth: number;
}) {
  const active = view.current_player === player;
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-3 rounded-lg bg-black/15 p-2.5',
        active && 'ring-2 ring-[#f0bd4e]',
      )}
    >
      {pile !== null && (
        <Pile
          cards={view.piles[pile]}
          label={`${view.player_names[player]}'s discard pile`}
          wildRank={view.wild_rank}
          width={cardWidth}
          target={view.drawable_piles.includes(pile)}
        />
      )}
      <div className="min-w-0 flex-1 text-felt-foreground">
        <p className="truncate text-sm font-semibold">{view.player_names[player]}</p>
        <p className="font-display text-sm leading-tight text-felt-muted">
          {view.hand_sizes[player]} cards
        </p>
        <p className="font-display text-sm leading-tight text-felt-muted">{view.totals[player]} pts</p>
        {view.dealer === player && (
          <p className="font-display text-sm leading-tight font-bold text-[#f7d98b]">Dealer</p>
        )}
      </div>
    </div>
  );
}

export function LaidMelds({ laid, name, wildRank }: { laid: LaidHand; name: string; wildRank: number }) {
  return (
    <section aria-label={`${name}'s melds`} className="rounded-lg bg-black/15 p-2 text-felt-foreground">
      <h4 className="mb-2 text-sm font-semibold">
        {name}
        <span className="font-normal text-felt-muted">
          {laid.leftover_count === 0 ? ' laid down everything' : ` has ${laid.leftover_count} left over`}
        </span>
      </h4>
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        {laid.melds.map((meld, m) => (
          <figure key={m}>
            <div className="flex">
              {meld.cards.map((card, i) => (
                <PlayingCard
                  key={i}
                  card={card}
                  wildRank={wildRank}
                  width={46}
                  style={{ marginLeft: i === 0 ? 0 : -22 }}
                />
              ))}
            </div>
            <figcaption className="font-display mt-1 text-sm text-felt-muted">{meldName(meld)}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** Everything on the table except the viewer's own hand. */
export function TableView({
  view,
  onDraw,
}: {
  view: GameView;
  onDraw?: (source: 'deck' | number) => void;
}) {
  const me = view.viewer ?? 0;
  const players = view.player_names.length;
  const others = Array.from({ length: players - 1 }, (_, i) => (me + i + 1) % players);
  const shared = view.pile_owners[0] === null;
  const drawing = view.phase === 'draw' && view.current_player === me;
  const pileProps = (pile: number) => ({
    cards: view.piles[pile],
    wildRank: view.wild_rank,
    target: drawing && view.drawable_piles.includes(pile),
    onPick: () => onDraw?.(pile),
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-felt-foreground">
        <p className="text-sm">
          Round {view.round + 1} of {view.num_rounds}
        </p>
        <WildBadge wildRank={view.wild_rank} />
      </div>
      <div
        className={cn(
          'grid grid-cols-2 gap-2 sm:grid-cols-3',
          others.length > 3 ? 'lg:grid-cols-6' : 'lg:grid-cols-3',
          others.length === 3 && shared && 'grid-cols-3',
        )}
      >
        {others.map((player) => (
          <Seat key={player} view={view} player={player} pile={shared ? null : player} cardWidth={58} />
        ))}
      </div>
      <div className="flex items-end justify-center gap-8 pt-2 text-felt-foreground">
        <figure className="flex flex-col items-center gap-2">
          <Deck
            count={view.deck_remaining}
            width={74}
            target={drawing && view.can_draw_from_deck}
            onPick={() => onDraw?.('deck')}
          />
          <figcaption className="font-display text-sm text-felt-muted">Deck, {view.deck_remaining}</figcaption>
        </figure>
        <figure className="flex flex-col items-center gap-2">
          <Pile
            {...pileProps(shared ? 0 : me)}
            label={shared ? 'Discard pile' : 'Your discard pile'}
            width={74}
          />
          <figcaption className="font-display text-sm text-felt-muted">
            {shared ? 'Discard pile' : 'Your pile'}
          </figcaption>
        </figure>
      </div>
      {view.laid.map((laid) => (
        <LaidMelds
          key={laid.player}
          laid={laid}
          name={view.player_names[laid.player]}
          wildRank={view.wild_rank}
        />
      ))}
    </div>
  );
}
