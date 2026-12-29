import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { DeckPicker } from '@/components/cards/deck-picker';
import { HandView } from '@/components/cards/hand-view';
import { FlipCard, PlayingCard } from '@/components/cards/playing-card';
import { SuitIcon } from '@/components/cards/suits';
import { Deck, Pile, TableView, WildBadge } from '@/components/cards/table-view';
import fixture from '@/fixtures/gallery.json';
import { cardCode, rankName, SUITS } from '@/lib/cards';
import { allCards, applyLayout, groupCards, handFromCards, sortLoose, ungroupCards, type Hand } from '@/lib/hand';
import { flyFrom } from '@/lib/motion';
import type { CardCode, GameView, Layout } from '@/types';

interface HandFixture {
  title: string;
  wild_rank: number;
  cards: CardCode[];
  best: Layout;
}

const HANDS = fixture.hands as unknown as HandFixture[];
const TABLES = {
  standard: fixture.standard_table as unknown as GameView,
  janet: fixture.aunt_janet_table as unknown as GameView,
  last: fixture.last_turns as unknown as GameView,
};
const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4">
      <h2 id={`${id}-title`} className="font-display text-2xl font-bold">
        {title}
      </h2>
      {note && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Felt({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl bg-felt p-3 sm:p-5 ${className}`}>{children}</div>;
}

function HandTools({
  hand,
  setHand,
  selected,
  setSelected,
  wildRank,
  best,
}: {
  hand: Hand;
  setHand: (hand: Hand) => void;
  selected: ReadonlySet<string>;
  setSelected: (keys: ReadonlySet<string>) => void;
  wildRank: number;
  best?: Layout;
}) {
  const apply = (next: Hand) => {
    setHand(next);
    setSelected(new Set());
  };
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button
        size="lg"
        variant="secondary"
        className="px-3 sm:px-5"
        onClick={() => apply(sortLoose(hand, 'rank', wildRank))}
      >
        Sort by rank
      </Button>
      <Button
        size="lg"
        variant="secondary"
        className="px-3 sm:px-5"
        onClick={() => apply(sortLoose(hand, 'suit', wildRank))}
      >
        Sort by suit
      </Button>
      {best && (
        <Button size="lg" variant="secondary" className="px-3 sm:px-5" onClick={() => apply(applyLayout(hand, best))}>
          Suggest melds
        </Button>
      )}
      <Button
        size="lg"
        variant="secondary"
        className="px-3 sm:px-5"
        disabled={selected.size < 3}
        onClick={() => apply(groupCards(hand, selected))}
      >
        Group selected
      </Button>
      <Button
        size="lg"
        variant="secondary"
        className="px-3 sm:px-5"
        disabled={selected.size === 0}
        onClick={() => apply(ungroupCards(hand, selected))}
      >
        Ungroup
      </Button>
    </div>
  );
}

function useSelection() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setSelected((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return { selected, setSelected, toggle };
}

function HandDemo({ data, suggested }: { data: HandFixture; suggested?: boolean }) {
  const [hand, setHand] = useState<Hand>(() => {
    const dealt = handFromCards(data.cards);
    return suggested ? applyLayout(dealt, data.best) : sortLoose(dealt, 'rank', data.wild_rank);
  });
  const { selected, setSelected, toggle } = useSelection();
  const drawn = useMemo(() => allCards(handFromCards(data.cards)).at(-1)!.key, [data]);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{data.title}</h3>
        <WildBadge wildRank={data.wild_rank} />
      </div>
      <Felt>
        <HandView
          hand={hand}
          wildRank={data.wild_rank}
          selected={selected}
          onSelect={toggle}
          onChange={setHand}
          drawnKey={drawn}
          label={data.title}
        />
        <HandTools {...{ hand, setHand, selected, setSelected, wildRank: data.wild_rank, best: data.best }} />
      </Felt>
    </div>
  );
}

function TableDemo({ view, best }: { view: GameView; best?: Layout }) {
  const [hand, setHand] = useState<Hand>(() => sortLoose(handFromCards(view.hand ?? []), 'rank', view.wild_rank));
  const { selected, setSelected, toggle } = useSelection();
  const [message, setMessage] = useState('');
  return (
    <Felt>
      <TableView
        view={view}
        onDraw={(source) =>
          setMessage(
            source === 'deck'
              ? 'You would draw from the deck.'
              : `You would take the top card of ${view.pile_owners[source] === null ? 'the discard pile' : source === view.viewer ? 'your own pile' : `${view.player_names[source]}'s pile`}.`,
          )
        }
      />
      <p className="mt-3 min-h-6 text-center text-sm text-felt-foreground" aria-live="polite">
        {message ||
          (view.phase === 'draw'
            ? `Your turn. Draw from the deck or ${view.pile_owners[0] === null ? 'take the top discard' : 'any outlined pile'}.`
            : view.final_turn
              ? 'Your last turn. Lay down what you can, then discard.'
              : 'Choose a card to discard.')}
      </p>
      <HandView hand={hand} wildRank={view.wild_rank} selected={selected} onSelect={toggle} onChange={setHand} />
      <HandTools {...{ hand, setHand, selected, setSelected, wildRank: view.wild_rank, best }} />
    </Felt>
  );
}

const DEMO_DEAL: CardCode[] = ['QH', '7*', 'Joker', '5C', '10D'];
const DEMO_DRAWS: CardCode[] = ['JS', '4H', 'K*', '9C'];

function MotionDemo() {
  const [dealt, setDealt] = useState(0);
  const [hand, setHand] = useState<{ key: number; card: CardCode; from: 'deck' | 'pile' }[]>([]);
  const [pile, setPile] = useState<CardCode[]>(['8S']);
  const [faceUp, setFaceUp] = useState(true);
  const deck = useRef<HTMLDivElement>(null);
  const discard = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<number, HTMLDivElement>());
  const seen = useRef(new Set<number>());
  const discardedFrom = useRef<DOMRect | null>(null);
  const next = useRef(0);

  useLayoutEffect(() => {
    let order = 0;
    for (const { key, from } of hand) {
      const el = cards.current.get(key);
      const source = (from === 'deck' ? deck : discard).current;
      if (!el || !source || seen.current.has(key)) continue;
      seen.current.add(key);
      flyFrom(el, source.getBoundingClientRect(), { delay: order * 90, turn: -12 });
      order += 1;
    }
  }, [hand]);

  useLayoutEffect(() => {
    if (discardedFrom.current && discard.current) {
      flyFrom(discard.current, discardedFrom.current, { turn: 6 });
      discardedFrom.current = null;
    }
  }, [pile]);

  const add = (codes: CardCode[], from: 'deck' | 'pile', reset = false) => {
    const fresh = codes.map((card) => ({ key: next.current++, card, from }));
    setHand((now) => (reset ? fresh : [...now, ...fresh]));
  };
  const throwLast = () => {
    const last = hand.at(-1);
    if (!last) return;
    discardedFrom.current = cards.current.get(last.key)?.getBoundingClientRect() ?? null;
    setHand(hand.slice(0, -1));
    setPile([...pile, last.card]);
  };

  return (
    <Felt>
      <div className="flex justify-center gap-6">
        <div ref={deck}>
          <Deck count={60} width={70} />
        </div>
        <div ref={discard}>
          <Pile cards={pile} label="Discard pile" wildRank={7} width={70} />
        </div>
        <FlipCard card="KD" faceUp={faceUp} width={70} wildRank={7} />
      </div>
      <div className="mt-4 flex h-[98px] justify-center">
        {hand.map(({ key, card }, i) => (
          <div
            key={key}
            ref={(el) => {
              if (el) cards.current.set(key, el);
              else cards.current.delete(key);
            }}
            className="relative"
            style={{ marginLeft: i === 0 ? 0 : -22 }}
          >
            <PlayingCard card={card} wildRank={7} width={68} play="drawn" />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button size="lg" variant="secondary" onClick={() => add(DEMO_DEAL, 'deck', true)}>
          Deal
        </Button>
        <Button
          size="lg"
          variant="secondary"
          disabled={hand.length > 7}
          onClick={() => {
            add([DEMO_DRAWS[dealt % DEMO_DRAWS.length]], 'deck');
            setDealt(dealt + 1);
          }}
        >
          Draw
        </Button>
        <Button
          size="lg"
          variant="secondary"
          disabled={pile.length === 0 || hand.length > 7}
          onClick={() => {
            add([pile.at(-1)!], 'pile');
            setPile(pile.slice(0, -1));
          }}
        >
          Take discard
        </Button>
        <Button size="lg" variant="secondary" disabled={hand.length === 0} onClick={throwLast}>
          Discard
        </Button>
        <Button size="lg" variant="secondary" onClick={() => setFaceUp(!faceUp)}>
          Flip the king
        </Button>
      </div>
    </Felt>
  );
}

function Faces() {
  const [wild, setWild] = useState(7);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-1" role="group" aria-label="Wild rank">
        <span className="mr-2 text-sm">Wild rank</span>
        {RANKS.map((rank) => (
          <Button
            key={rank}
            size="sm"
            variant={rank === wild ? 'default' : 'outline'}
            aria-pressed={rank === wild}
            aria-label={`${rankName(rank)}s wild`}
            onClick={() => setWild(rank)}
          >
            {{ 11: 'J', 12: 'Q', 13: 'K' }[rank] ?? rank}
          </Button>
        ))}
      </div>
      <Felt>
        <div className="space-y-4">
          {SUITS.map((suit) => (
            <div key={suit}>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-felt-foreground capitalize">
                <SuitIcon suit={suit} className="size-4" />
                {suit}
              </p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-11">
                {RANKS.map((rank) => (
                  <PlayingCard key={rank} card={cardCode(rank, suit)} wildRank={wild} width={96} className="!w-full" />
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-3">
            <PlayingCard card="Joker" width={96} />
            <PlayingCard card={null} width={96} />
          </div>
        </div>
      </Felt>
    </>
  );
}

const PICTURES: { card: CardCode; label: string }[] = [
  ...[13, 12, 11].flatMap((rank) =>
    SUITS.map((suit) => ({ card: cardCode(rank, suit), label: `${rankName(rank)} of ${suit}` })),
  ),
  { card: 'Joker', label: 'joker' },
  { card: '7D', label: '7s turn wild' },
];

function PictureDemo() {
  const [plays, setPlays] = useState<number[]>(PICTURES.map(() => 0));
  return (
    <Felt>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
        {PICTURES.map(({ card, label }, i) => (
          <button
            key={card}
            type="button"
            className="cursor-pointer space-y-1 rounded-md text-sm text-felt-foreground outline-none focus-visible:ring-4 focus-visible:ring-[#9fd8ff]"
            onClick={() => setPlays(plays.map((n, at) => (at === i ? n + 1 : n)))}
          >
            <PlayingCard
              key={plays[i]}
              card={card}
              wildRank={card === '7D' && plays[i] > 0 ? 7 : undefined}
              width={150}
              className="!w-full"
              play={plays[i] === 0 ? undefined : card === '7D' ? 'wild' : 'drawn'}
              decorative
            />
            <span className="block">{label}</span>
          </button>
        ))}
      </div>
    </Felt>
  );
}

const STATES = [
  { name: 'Normal', props: {} },
  { name: 'Selected', props: { selected: true } },
  { name: 'Can be taken', props: { target: true } },
  { name: 'Not available', props: { disabled: true } },
  { name: 'Wild this round', props: { wildRank: 12 } },
];

export default function GalleryRoute() {
  return (
    <main className="mx-auto max-w-6xl space-y-12 gutter py-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Card gallery</h1>
          <p className="mt-1 max-w-prose text-muted-foreground">
            Every face, state and table layout for Five Crowns. Hands and tables come from real engine games.
          </p>
        </div>
      </header>

      <DeckPicker />

      <Section id="courts" title="Court cards, joker and back">
        <Felt>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {['K*', 'QH', 'JC', 'Joker'].map((card) => (
              <PlayingCard key={card} card={card} width={220} className="!w-full" />
            ))}
            <PlayingCard card={null} width={220} className="!w-full" />
          </div>
        </Felt>
      </Section>

      <Section
        id="hands"
        title="Hands"
        note="Tap to select, drag to move, or use the arrow keys, with Alt to move a card. Suggested melds come from the engine's solver."
      >
        <div className="grid gap-8">
          <HandDemo data={HANDS[2]} />
          <HandDemo data={HANDS[2]} suggested />
          <HandDemo data={HANDS[3]} suggested />
          <HandDemo data={HANDS[1]} />
          <HandDemo data={HANDS[0]} />
        </div>
      </Section>

      <Section
        id="janet"
        title="Aunt Janet's table, seven players"
        note="Everyone has their own discard pile, and you may take the top card of any of them."
      >
        <TableDemo view={TABLES.janet} />
      </Section>

      <Section id="standard" title="Standard table, four players">
        <TableDemo view={TABLES.standard} />
      </Section>

      <Section id="last" title="Last turn, with melds on the table">
        <TableDemo view={TABLES.last} />
      </Section>

      <Section
        id="motion"
        title="Motion"
        note="With reduced motion turned on in your system, cards change place without moving."
      >
        <MotionDemo />
      </Section>

      <Section
        id="pictures"
        title="Moving pictures"
        note="Tap a card. Its picture moves once, as it does when the card is drawn, taken or discarded."
      >
        <PictureDemo />
      </Section>

      <Section id="states" title="States and sizes">
        <Felt>
          <div className="flex flex-wrap gap-6">
            {STATES.map(({ name, props }) => (
              <figure key={name}>
                <PlayingCard card="QS" width={84} {...props} />
                <figcaption className="mt-3 text-sm text-felt-foreground">{name}</figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-end gap-3">
            {[32, 44, 58, 74, 96, 128].map((width) => (
              <PlayingCard key={width} card="10H" wildRank={9} width={width} />
            ))}
            {[32, 44, 58, 74].map((width) => (
              <PlayingCard key={width} card="JD" wildRank={11} width={width} />
            ))}
          </div>
        </Felt>
      </Section>

      <Section id="faces" title="All faces" note="Pick a wild rank to see how the cards change from round to round.">
        <Faces />
      </Section>
    </main>
  );
}
