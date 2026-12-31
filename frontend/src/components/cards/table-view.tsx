import { ChevronRight } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useDeck } from '@/decks';
import { BotBadge, type SeatBot } from '@/components/game/bot-badge';
import type { CardCode, GameView, LaidHand } from '@/types';
import { cardName, meldName, parseCard, rankLabel, rankName } from '@/lib/cards';
import {
  describeEvent,
  eventsSinceMyTurn,
  isPlaying,
  isShared,
  pileName,
  playerName,
  possessive,
  seatOrder,
  type TableEvent,
} from '@/lib/table';
import { useSoftDisabled } from '@/lib/keep-focus';
import { useTableSize, type TableSize } from '@/lib/table-size';
import { cn } from '@/lib/utils';
import { PlayingCard } from './playing-card';
import { SuitIcon } from './suits';

export function WildBadge({ wildRank }: { wildRank: number }) {
  const { joker } = useDeck();
  return (
    <p
      className="font-display rounded-md px-2 py-0.5 text-base leading-6 font-bold whitespace-nowrap"
      style={{ background: joker.paper, color: joker.ink }}
    >
      {rankName(wildRank)[0].toUpperCase() + rankName(wildRank).slice(1)}s{' '}
      <span className="max-[419px]:sr-only">are </span>wild
    </p>
  );
}

/** A card small enough to sit in a sentence. */
export function CardChip({ card, wildRank }: { card: CardCode; wildRank?: number }) {
  const face = parseCard(card);
  const wild = !face || face.rank === wildRank;
  const deck = useDeck();
  const { paper, ink } = face ? deck.colors(face.suit, wild) : deck.joker;
  return (
    <span
      role="img"
      aria-label={cardName(card, wildRank)}
      className="font-display inline-flex h-5 items-center gap-0.5 rounded px-1 align-middle text-base leading-none font-bold"
      style={{ background: paper, color: ink }}
    >
      {face ? rankLabel(face.rank) : 'Joker'}
      {face && (
        <span aria-hidden>
          <SuitIcon suit={face.suit} className="size-3" />
        </span>
      )}
      {face && wild && (
        <svg viewBox="-11 -9 22 15" aria-hidden className="h-2 w-3">
          <path d="M-8 5-10-5.5l5.5 4L0-8.5l4.5 7L10-5.5 8 5Z" fill="currentColor" />
        </svg>
      )}
    </span>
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
  fresh,
  pictureMs,
}: {
  cards: string[];
  label: string;
  wildRank: number;
  width: number;
  target?: boolean;
  disabled?: boolean;
  onPick?: () => void;
  /** The top card has just been discarded. */
  fresh?: boolean;
  pictureMs?: number;
}) {
  const top = cards.at(-1);
  const { sides } = useDeck();
  const soft = useSoftDisabled(!target || !onPick);
  if (top === undefined) {
    return (
      <div
        role="img"
        aria-label={`${label}, empty`}
        className="card-slot font-display grid shrink-0 place-items-center text-sm text-felt-muted"
        style={{ width, fontSize: `min(0.875rem, ${width * 0.4}px)` }}
      >
        Empty
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={soft.inert ? undefined : onPick}
      {...soft.props}
      aria-label={`${label}: ${cardName(top, wildRank)}, ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`}
      // As wide as a finger, and not into a badge above or beside it.
      style={{ '--reach': `${Math.min(0, (width - 44) / 2)}px` } as CSSProperties}
      className="relative block rounded-md outline-none after:absolute after:inset-x-(--reach) after:top-0 after:-bottom-1.5 focus-visible:ring-4 focus-visible:ring-[#9fd8ff] enabled:cursor-pointer enabled:transition-transform enabled:hover:-translate-y-1 motion-reduce:enabled:hover:translate-y-0"
    >
      {cards.length > 1 && (
        <span
          aria-hidden
          className="absolute inset-0 translate-x-[3px] translate-y-[3px] rounded-md shadow-[0_1px_0_rgb(0_0_0/0.3)]"
          style={{ background: sides[1] }}
        />
      )}
      <PlayingCard
        key={cards.length}
        card={top}
        wildRank={wildRank}
        width={width}
        target={target}
        disabled={disabled}
        play={fresh ? 'played' : undefined}
        playMs={pictureMs}
        decorative
      />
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
  const soft = useSoftDisabled(!target || !onPick);
  const { sides } = useDeck();
  return (
    <button
      type="button"
      onClick={soft.inert ? undefined : onPick}
      {...soft.props}
      aria-label={`Deck, ${count} cards left`}
      className="relative block rounded-md outline-none focus-visible:ring-4 focus-visible:ring-[#9fd8ff] enabled:cursor-pointer"
    >
      <span
        aria-hidden
        className="absolute inset-0 translate-x-[5px] translate-y-[5px] rounded-md shadow-[0_1px_0_rgb(0_0_0/0.3)]"
        style={{ background: sides[1] }}
      />
      <span
        aria-hidden
        className="absolute inset-0 translate-x-[2.5px] translate-y-[2.5px] rounded-md shadow-[0_1px_0_rgb(0_0_0/0.3)]"
        style={{ background: sides[0] }}
      />
      <PlayingCard card={null} width={width} target={target} decorative />
    </button>
  );
}

export function MeldCards({ cards, wildRank, width = 46 }: { cards: CardCode[]; wildRank: number; width?: number }) {
  return (
    <div className="flex">
      {cards.map((card, i) => (
        <PlayingCard
          key={i}
          card={card}
          wildRank={wildRank}
          width={width}
          style={{ marginLeft: i === 0 ? 0 : -width * 0.48 } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function LaidMelds({
  laid,
  name,
  wildRank,
  compact,
  width = compact ? 32 : 46,
}: {
  laid: LaidHand;
  name: string;
  wildRank: number;
  compact?: boolean;
  width?: number;
}) {
  return (
    <section aria-label={`${possessive(name)} melds`} className="rounded-lg bg-black/15 p-2 text-felt-foreground">
      <h4 className="mb-2 text-sm font-semibold">
        {name}
        <span className="font-normal text-felt-muted">
          {laid.leftover_count === 0 ? ': laid down everything' : `: ${laid.leftover_count} left over`}
        </span>
      </h4>
      <div className={cn('flex flex-wrap gap-y-3', compact ? 'gap-x-2' : 'gap-x-4')}>
        {laid.melds.map((meld, m) => (
          <figure key={m}>
            <MeldCards cards={meld.cards} wildRank={wildRank} width={width} />
            <figcaption className={cn('font-display mt-1 text-sm text-felt-muted', compact && 'sr-only')}>
              {meldName(meld)}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function seatTag(view: GameView, position: number, count: number): string | null {
  if (view.viewer === null) return null;
  if (count === 1) return 'Opponent';
  if (position === 0) return 'After you';
  if (position === count - 1) return 'Before you';
  return null;
}

/** On the narrowest phones seven seats leave no space for the "you", and `short` leaves none anywhere. */
function SeatTag({ tag, short }: { tag: string; short: boolean }) {
  const [word, you] = tag.split(' ');
  return (
    <>
      {word}
      {you && <span className={short ? 'sr-only' : 'max-[374px]:sr-only'}> {you}</span>}
    </>
  );
}

/** A hand as everyone else sees it: how many cards, and nothing more. */
function Backs({ count, width }: { count: number; width: number }) {
  return (
    <div aria-hidden className="my-1.5 flex w-full justify-center" style={{ height: width * 1.4 }}>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className={i === count - 1 ? 'shrink-0' : 'max-w-[34%] min-w-0 shrink'}
          style={{ width: i === count - 1 ? width : width * 0.34 }}
        >
          <PlayingCard card={null} width={width} decorative />
        </div>
      ))}
    </div>
  );
}

/** From these widths on, with text of the usual size, a seat has room next to its badge. */
const ROOM_FOR = { offline: 52, beforeYou: 74, finger: 84, word: 100, longName: 160 };
/** Where the badge comes right after the name. Upright, a phone has no height for it unless the seat is all alone. */
const badgeAtName = (size: TableSize) =>
  (size.seatWidth * 16) / size.rem >= (size.wide || size.side ? ROOM_FOR.longName : 300);

function SeatBox({
  view,
  player,
  first,
  tag,
  note,
  bot,
  size,
  onDraw,
  pictureMs,
  tallNames,
}: {
  view: GameView;
  player: number;
  first: boolean;
  tag: string | null;
  note?: string | null;
  bot?: SeatBot | null;
  size: TableSize;
  onDraw?: (source: 'deck' | number) => void;
  pictureMs?: number;
  /** Someone's name needs two lines, so everyone's gets them and the rows line up. */
  tallNames: boolean;
}) {
  const shared = isShared(view);
  const cardWidth = size.seat;
  const small = !size.wide && cardWidth < 52;
  const active = isPlaying(view) && view.current_player === player;
  const laid = view.laid.find((l) => l.player === player);
  const last = view.turns.at(-1);
  // On a phone on its side the words go next to the pile, not above and below it.
  const beside = size.side && !shared;
  // The badge has the free corner next to the tag, or a line of its own beside the pile. Its space
  // to tap ends where the pile begins, and never makes the seat larger.
  const room = (size.seatWidth * 16) / size.rem;
  const named = !beside && badgeAtName(size);
  const corner = !!bot && !beside && !named;
  const icon = corner && room < ROOM_FOR.word;
  const badge = bot && (
    <BotBadge
      name={view.player_names[player]}
      bot={bot}
      rules={view.rules}
      icon={icon}
      className={
        beside
          ? cn(
              'absolute inset-x-0 -bottom-0.5 items-end justify-center touch:top-0',
              size.packed
                ? 'touch:-right-0.5'
                : room < ROOM_FOR.finger && 'touch:-right-2.5 touch:-left-0.5 touch:pr-2',
            )
          : named
            ? cn(
                '-my-1 touch:before:absolute touch:before:inset-x-0 touch:before:h-11',
                size.side ? 'touch:before:-top-1' : 'touch:before:-top-2',
              )
            : cn(
                'absolute top-0 left-0 touch:h-11 touch:w-full',
                icon ? 'p-px' : 'p-0.5',
                size.side ? 'touch:-top-1 touch:pt-1.5' : 'touch:-top-2 touch:pt-2.5',
              )
      }
    />
  );
  const clear = corner && (icon ? (room < ROOM_FOR.offline ? 'pl-4 tracking-tighter' : 'pl-4') : 'pl-8');
  const tagLine = (
    <p
      className={cn(
        'font-display h-4 leading-4 whitespace-nowrap',
        small ? 'text-xs' : 'text-sm',
        active ? 'font-bold text-[#f7d98b]' : 'text-felt-muted',
        clear,
      )}
    >
      {note ??
        (active ? (
          'Playing'
        ) : tag ? (
          <SeatTag tag={tag} short={icon && room < ROOM_FOR.beforeYou} />
        ) : (
          <span className="sr-only">{`Seat ${player + 1}`}</span>
        ))}
    </p>
  );
  const nameText = (
    <p
      className={cn(
        'font-display line-clamp-2 w-full font-bold wrap-anywhere',
        size.wide ? 'text-base leading-5' : 'text-[0.8125rem] leading-[0.875rem]',
        tallNames && !beside && 'flex items-center justify-center',
        tallNames && !beside && (size.wide ? 'h-10' : 'h-7'),
        bot && named && 'w-auto min-w-0',
        size.side && corner && (icon ? 'px-4' : 'px-8'),
      )}
    >
      {tallNames && !beside ? (
        <span className="line-clamp-2">{view.player_names[player]}</span>
      ) : (
        view.player_names[player]
      )}
    </p>
  );
  const nameLine =
    bot && named ? (
      <div className="flex w-full items-center justify-center gap-1.5">
        {nameText}
        {badge}
      </div>
    ) : (
      nameText
    );
  const pointsLine = (
    <p className="font-display text-sm leading-4 whitespace-nowrap text-felt-muted">
      {laid ? (
        <span className="font-bold text-[#f7d98b]">
          {view.went_out === player ? (beside ? 'Out' : 'Went out') : small ? 'Down' : 'Laid down'}
        </span>
      ) : (
        <>
          <span className={cn(!size.wide && 'sr-only')}>{view.hand_sizes[player]} cards, </span>
          {view.totals[player]} pts
        </>
      )}
    </p>
  );
  return (
    <li
      className={cn('flex min-w-0 flex-1', size.wide && 'max-w-72')}
      style={size.wraps ? { flex: `0 1 ${size.seatWidth}px` } : undefined}
      aria-current={active || undefined}
    >
      {!first && !size.packed && (
        <ChevronRight aria-hidden className="size-3.5 shrink-0 self-center text-felt-muted" strokeWidth={3} />
      )}
      <div
        data-spot={`seat-${player}`}
        className={cn(
          'relative flex min-w-0 flex-1 items-center rounded-lg bg-black/15 px-0.5 pt-0.5 pb-1 text-center text-felt-foreground',
          size.side && !shared ? 'gap-1' : 'flex-col',
          active && 'bg-black/35 ring-2 ring-[#f0bd4e]',
        )}
      >
        {corner && badge}
        {(!size.side || (shared && (note || active))) && tagLine}
        {beside || nameLine}
        {!shared && (
          <div data-spot={`pile-${player}`} className="my-1">
            <Pile
              cards={view.piles[player]}
              label={`${possessive(view.player_names[player])} discard pile`}
              wildRank={view.wild_rank}
              width={cardWidth}
              target={onDraw && view.drawable_piles.includes(player)}
              onPick={onDraw && (() => onDraw(player))}
              fresh={view.phase !== 'discard' && last?.discard_pile === player}
              pictureMs={pictureMs}
            />
          </div>
        )}
        {size.backs > 0 && <Backs count={laid ? 0 : view.hand_sizes[player]} width={size.backs} />}
        {beside ? (
          <div className="relative min-w-0 flex-1">
            {nameLine}
            {note || active || laid ? (note ? tagLine : laid ? pointsLine : tagLine) : pointsLine}
            {bot && <div className="h-4">{badge}</div>}
          </div>
        ) : (
          (!size.side || !(note || active)) && pointsLine
        )}
      </div>
    </li>
  );
}

function PickupLine({ view, event }: { view: GameView; event: TableEvent }) {
  const name = playerName(view, event.player);
  if (event.source.from === 'deck') {
    return <span className="text-felt-muted">{name} drew from the deck</span>;
  }
  return (
    <span className="font-semibold">
      {name} took <CardChip card={event.drawn!} wildRank={view.wild_rank} />{' '}
      {isShared(view) ? '' : `from ${pileName(view, event.source.pile, event.player)}`}
    </span>
  );
}

/** Who took what since the viewer last played. */
function News({ view, height, large, terse }: { view: GameView; height: number; large: boolean; terse: boolean }) {
  const events = eventsSinceMyTurn(view);
  const latest = events[0];
  return (
    <div className="min-w-0 flex-1 self-stretch rounded-lg bg-black/15 px-2 py-1 text-felt-foreground">
      <p className={cn('font-display text-sm leading-5 text-felt-muted', terse && 'sr-only')}>
        {view.viewer === null ? 'Recent draws' : 'Since your last turn'}
      </p>
      <ol
        // Whole lines only.
        style={{ maxHeight: `round(down, ${height}px, ${large ? 1.5 : 1.25}rem)` }}
        className={cn(
          'overflow-y-auto wrap-anywhere',
          'min-h-lh',
          large ? 'text-base leading-6' : 'text-[0.8125rem] leading-5',
        )}
        tabIndex={events.length > 3 ? 0 : undefined}
        aria-label="Recent draws, newest first"
      >
        {events.length === 0 && <li className="text-felt-muted">Nothing yet</li>}
        {events.map((event) => (
          <li key={event.key}>
            <PickupLine view={view} event={event} />
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">
        {latest && describeEvent(view, latest)}
      </p>
    </div>
  );
}

/** Everything on the table except the hand itself. */
export function TableView({
  view,
  onDraw,
  pictureMs,
  size: given,
  aside,
  notes,
  bots,
  melds,
}: {
  view: GameView;
  /** Given only when the viewer may draw. */
  onDraw?: (source: 'deck' | number) => void;
  pictureMs?: number;
  /** Measured by the table itself when it is not part of a board. */
  size?: TableSize;
  aside?: ReactNode;
  /** A word about a player in place of their position. */
  notes?: (string | null)[];
  /** The bot in each seat, or null for a person. */
  bots?: (SeatBot | null)[];
  /** The way to everyone's melds, where there is no space to show them. */
  melds?: ReactNode;
}) {
  const [ref, own] = useTableSize(view, false);
  const size = given ?? own;
  const { wide, pile: pileCard } = size;
  const me = view.viewer;
  const order = seatOrder(view);
  const shared = isShared(view);
  const pile = shared ? 0 : me;
  const myTurn = me !== null && isPlaying(view) && view.current_player === me;
  const last = view.turns.at(-1);
  const tallNames = order.some((p) => {
    const beside = bots?.[p] && (size.side || badgeAtName(size)) ? 36 : 0;
    return view.player_names[p].length * (wide ? 7.6 : 6.2) > size.seatWidth - beside;
  });
  const news = aside ?? (
    <News view={view} height={pileCard * 1.4 - (melds ? 30 : 8)} large={pileCard > 110} terse={!!melds} />
  );
  const handless = me === null || view.laid.some((l) => l.player === me);
  return (
    <div ref={ref} className={size.side ? 'contents' : 'space-y-2'}>
      <ol
        data-part="seats"
        className={cn(
          'flex items-stretch justify-center',
          size.packed && 'gap-1',
          size.wraps && 'flex-wrap',
          size.side && 'col-span-2 gap-1',
        )}
        aria-label={me === null ? 'Players in turn order' : 'Other players, in turn order after you'}
      >
        {order.map((player, i) => (
          <SeatBox
            key={player}
            view={view}
            player={player}
            first={i === 0}
            tag={seatTag(view, i, order.length)}
            note={notes?.[player]}
            bot={bots?.[player]}
            size={size}
            onDraw={onDraw}
            pictureMs={pictureMs}
            tallNames={tallNames}
          />
        ))}
      </ol>
      <div
        data-part={size.side ? 'beside' : 'piles'}
        className={cn(
          'flex items-center gap-3 text-felt-foreground',
          wide && 'mx-auto w-full gap-6 pt-1.5',
          size.side && 'col-start-1 row-start-2 justify-center',
        )}
        style={wide ? { maxWidth: pileCard * 2 + 480 } : undefined}
      >
        <figure className="flex shrink-0 flex-col items-center gap-1">
          <div data-spot="deck">
            <Deck
              count={view.deck_remaining}
              width={pileCard}
              target={!!onDraw && view.can_draw_from_deck}
              onPick={onDraw && (() => onDraw('deck'))}
            />
          </div>
          <figcaption className="font-display text-sm leading-4 text-felt-muted">
            Deck, {view.deck_remaining}
          </figcaption>
        </figure>
        {pile !== null && (
          <figure
            className={cn(
              'flex shrink-0 flex-col items-center gap-1 rounded-lg',
              !shared && myTurn && 'ring-2 ring-[#f0bd4e] ring-offset-4 ring-offset-felt',
            )}
          >
            <div data-spot={`pile-${pile}`}>
              <Pile
                cards={view.piles[pile]}
                label={shared ? 'Discard pile' : 'Your discard pile'}
                wildRank={view.wild_rank}
                width={pileCard}
                target={!!onDraw && view.drawable_piles.includes(pile)}
                onPick={onDraw && (() => onDraw(pile))}
                fresh={view.phase !== 'discard' && last?.discard_pile === pile}
                pictureMs={pictureMs}
              />
            </div>
            <figcaption className="font-display text-sm leading-4 text-felt-muted">
              {shared ? 'Discards' : 'Your pile'}
            </figcaption>
          </figure>
        )}
        {!size.side && (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 self-stretch">
            {news}
            {melds}
          </div>
        )}
      </div>
      {size.side && handless && <div className="col-start-2 row-start-3 flex">{news}</div>}
    </div>
  );
}
