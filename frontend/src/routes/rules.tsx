import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PlayingCard } from '@/components/cards/playing-card';
import { SuitIcon } from '@/components/cards/suits';
import { Lesson } from '@/components/rules/lesson';
import { MeldBuilder } from '@/components/rules/meld-builder';
import { Button } from '@/components/ui/button';
import { cardCode, cardName, rankName, SUITS } from '@/lib/cards';
import { bestTurn, cardPoints } from '@/lib/engine';
import { possessive } from '@/lib/table';
import type { GameView } from '@/types';

const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

function Chapter({ id, title, children, play }: { id: string; title: string; children: ReactNode; play: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4 space-y-4">
      <div className="max-w-prose space-y-2">
        <h2 id={`${id}-title`} className="font-display text-3xl font-bold text-balance">
          {title}
        </h2>
        {children}
      </div>
      {play}
    </section>
  );
}

function WildRounds() {
  const [round, setRound] = useState(0);
  const wild = round + 3;
  return (
    <div className="space-y-4 rounded-xl bg-felt p-3 text-felt-foreground sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={round === 0} onClick={() => setRound(round - 1)}>
          Back
        </Button>
        <p className="font-display flex-1 text-center text-xl font-bold" aria-live="polite">
          Round {round + 1}: {wild} cards each, {rankName(wild)}s are wild
        </p>
        <Button variant="secondary" disabled={round === 10} onClick={() => setRound(round + 1)}>
          Next round
        </Button>
      </div>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6 lg:grid-cols-12">
        {[...RANKS.map((rank, i) => cardCode(rank, SUITS[i % 5])), 'Joker'].map((card, i) => {
          const isWild = RANKS[i] === wild;
          return (
            <li key={card} className="text-center">
              <PlayingCard
                key={String(isWild)}
                card={card}
                wildRank={wild}
                width={80}
                className="!w-full"
                play={isWild ? 'wild' : undefined}
              />
              <p className="font-display mt-1 text-base">{cardPoints(card, wild)} pts</p>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-felt-muted">
        Points count against you if the card is left in your hand. A wild card costs 20 and a joker 50, so do not get
        caught holding one.
      </p>
    </div>
  );
}

const isMine = (view: GameView) => view.current_player === view.viewer;

function goOutCoach(view: GameView): ReactNode {
  if (view.laid.some((l) => l.player === view.viewer)) return 'You are out. Everyone else gets one last turn.';
  if (!isMine(view)) return `${view.player_names[view.current_player]} is playing.`;
  if (view.phase === 'draw') return 'The face-up card does not help you. Draw from the deck.';
  if (view.can_go_out) return 'A run of three, with one card to discard. That is your whole hand.';
  return 'Not quite. Discard your most expensive loose card and wait for your next turn.';
}

function lastTurnCoach(view: GameView): ReactNode {
  if (view.laid.some((l) => l.player === view.viewer)) return 'Your hand is down. Waiting for the others.';
  if (view.phase === 'draw') {
    return `${view.player_names[view.went_out ?? 1]} went out, so this is your last turn. Draw a card.`;
  }
  return 'Group what melds (Melds does it for you), pick a discard, then lay down.';
}

/** Piles whose top card would let the reader go out right now. */
function helpfulPiles(view: GameView): number[] {
  return view.drawable_piles.filter((pile) => {
    const best = bestTurn([...(view.hand ?? []), view.piles[pile].at(-1)!], view.wild_rank);
    return best?.layout.points === 0;
  });
}

function janetCoach(view: GameView): ReactNode {
  if (view.laid.some((l) => l.player === view.viewer)) return 'You are out. Everyone else gets one last turn.';
  if (!isMine(view)) {
    return view.turns.length < 4
      ? 'Each player discards onto their own pile. Watch the piles appear.'
      : `${view.player_names[view.current_player]} is playing.`;
  }
  if (view.phase === 'draw') {
    if (view.drawable_piles.length === 0)
      return 'No card is flipped at the start, so there is nothing to take. Draw from the deck.';
    const pile = helpfulPiles(view)[0];
    if (pile !== undefined) {
      const top = cardName(view.piles[pile].at(-1)!);
      const whose = pile === view.viewer ? 'your own pile' : `${possessive(view.player_names[pile])} pile`;
      return `Take any top card you like, even your own. The ${top} on ${whose} completes your hand.`;
    }
    return 'Take any top card you like, even your own, or draw from the deck.';
  }
  if (view.final_turn) return 'Last turn: group what melds, pick a discard, then lay down.';
  if (view.can_go_out) return 'That completes your hand.';
  return view.turns.length === 0
    ? 'Your discard starts your own pile, and anyone may take it.'
    : 'Discard onto your own pile. Think about who could use it.';
}

function scoreLine(view: GameView): string {
  const mine = view.results?.[view.viewer ?? 0].points ?? 0;
  return mine === 0
    ? 'You scored nothing, which is the best you can do.'
    : `You scored ${mine} points. Low scores win.`;
}

const FINE_PRINT: [string, string][] = [
  ['How many can play?', 'Two to seven. The box also describes a separate solitaire game, which is not here.'],
  ['Who deals first?', 'The rulebook does not say. Here it is random, and then the deal passes to the left.'],
  ['Can a meld be all wild cards?', 'Yes. Any number of wild cards may go in a meld.'],
  ['Can I add cards to someone else’s melds?', 'No. You can only lay down melds of your own.'],
  ['Can I discard the card I just took?', 'Yes. The rulebook does not forbid it.'],
  [
    'Do I have to go out?',
    'No. The game tells you when you can, and you decide. If you wait, someone else may go out first.',
  ],
  [
    'What if I miss a meld on my last turn?',
    'You choose your own melds and pay for any you miss. With hints on, the game warns you first.',
  ],
  ['What if two players tie?', 'They share the win. The 2019 rulebook also allows an extra six-card round.'],
  [
    'What if the deck runs out?',
    'The top discard stays where it is and the rest are shuffled into a new deck. The rulebook says to shuffle the discards but does not mention the top card.',
  ],
  [
    'What if the deck runs out under Aunt Janet’s Rules?',
    'Her rules do not cover it, because it does not come up in real play. As this app’s own fallback, every pile keeps its top card and the rest are shuffled into a new deck.',
  ],
  [
    'Can a round go on forever?',
    'Not here. After 100 laps with nobody out, everyone takes one last turn. That is this app’s own limit, and normal play never gets near it.',
  ],
];

export default function RulesRoute() {
  return (
    <main className="mx-auto max-w-4xl space-y-14 gutter py-6">
      <header className="max-w-prose space-y-3">
        <h1 className="font-display text-5xl font-bold">How to play</h1>
        <p>
          Put your whole hand into melds before anyone else does. Whatever is left over scores against you, and the
          lowest total after eleven rounds wins.
        </p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          There are five suits:
          {SUITS.map((suit) => (
            <span key={suit} className="inline-flex items-center gap-1 font-medium">
              <SuitIcon suit={suit} className="size-4" />
              {suit}
            </span>
          ))}
        </p>
        <p>Each runs from 3 to king, and there are two copies of every card plus six jokers.</p>
      </header>

      <Chapter
        id="book"
        title="A book is three or more of one rank"
        play={
          <MeldBuilder
            tray={['9H', '4C', '9S', 'JD', '9*', '10H']}
            wildRank={13}
            goal="book"
            success="Suits do not matter in a book."
          />
        }
      >
        <p>Find the book in these cards.</p>
      </Chapter>

      <Chapter
        id="run"
        title="A run is three or more in a row, in one suit"
        play={
          <MeldBuilder
            tray={['6C', '8C', '7D', '5C', '7C', 'QC']}
            wildRank={13}
            goal="run"
            success="A fourth neighbor would make it longer."
          />
        }
      >
        <p>Watch the suit: one of these cards is the right number and the wrong suit.</p>
      </Chapter>

      <Chapter id="wild-rounds" title="The wild card changes every round" play={<WildRounds />}>
        <p>
          You start with three cards, and 3s are wild. Each round you get one more card, and the wild rank moves up with
          it. Jokers are always wild.
        </p>
      </Chapter>

      <Chapter
        id="wilds"
        title="A wild card can be any card"
        play={
          <MeldBuilder
            tray={['6H', '8H', '4C', 'KD', '10S', 'Joker']}
            wildRank={4}
            goal="run"
            success="The gap is filled."
          />
        }
      >
        <p>In round 2 the 4s are wild. Build a run of hearts, even though the 7 is missing.</p>
      </Chapter>

      <Chapter
        id="go-out"
        title="Draw one, discard one, and go out when everything melds"
        play={
          <Lesson
            name="go_out"
            coach={goOutCoach}
            ending={(view) => `${scoreLine(view)} In a real game the next round starts with one more card.`}
          />
        }
      >
        <p>
          On your turn, draw from the deck or take the top discard. Then discard one card. If every other card is in a
          meld, you can lay your hand down and go out.
        </p>
      </Chapter>

      <Chapter
        id="last-turn"
        title="When someone goes out, you get one last turn"
        play={
          <Lesson
            name="last_turn"
            coach={lastTurnCoach}
            ending={(view) => `${scoreLine(view)} The cards marked as left over are the ones that counted.`}
          />
        }
      >
        <p>Lay down whatever you can. This is round 4, so you hold six cards and 6s are wild.</p>
      </Chapter>

      <Chapter
        id="aunt-janet"
        title="Aunt Janet’s Rules"
        play={
          <Lesson
            name="aunt_janet"
            coach={janetCoach}
            ending={(view) => `${scoreLine(view)} Everything else works the same as in the standard game.`}
          />
        }
      >
        <p>
          These are the house rules of Dante’s great-aunt Janet. Everyone keeps a discard pile of their own, and on your
          turn you may take the top card of any pile on the table, including yours.
        </p>
        <p>No card is flipped after the deal, so the first player has nothing to take.</p>
      </Chapter>

      <section aria-labelledby="fine-print" className="space-y-3">
        <h2 id="fine-print" className="font-display text-3xl font-bold">
          Questions that come up
        </h2>
        <div className="divide-y rounded-xl border bg-card">
          {FINE_PRINT.map(([question, answer]) => (
            <details key={question} className="px-4 py-1">
              <summary className="cursor-pointer py-3 font-medium">{question}</summary>
              <p className="max-w-prose pb-3 text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
        <Button asChild size="lg">
          <Link to="/play">Play a game</Link>
        </Button>
      </section>
    </main>
  );
}
