import { useEffect, useId, useState } from 'react';
import { chooseDeck, DECKS, loadDeck, useDeckId, type DeckId } from '@/decks';
import type { Deck } from '@/decks/deck';
import type { CardCode } from '@/types';

/** Two people, a number, and the back. */
const SAMPLE: (CardCode | null)[] = ['QH', 'KC', '7*', null];

function Sample({ deck }: { deck: Deck | undefined }) {
  return (
    <span aria-hidden className="flex w-full justify-center">
      {SAMPLE.map((card, i) => (
        // Shares of the width, so that four cards always fit.
        <span key={i} className="playing-card w-[34%] shrink-0 not-first:-ml-[12%]">
          {deck && (
            <svg viewBox={deck.viewBox}>
              {card === null ? <deck.Back /> : <deck.Face card={card} wild={false} simple={false} />}
            </svg>
          )}
        </span>
      ))}
    </span>
  );
}

/** Which cards to play with. The choice belongs to this device and changes every card at once. */
export function DeckPicker() {
  const name = useId();
  const chosen = useDeckId();
  const [decks, setDecks] = useState<Partial<Record<DeckId, Deck>>>({});
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    let gone = false;
    for (const { id } of DECKS) {
      loadDeck(id).then(
        (deck) => gone || setDecks((now) => ({ ...now, [id]: deck })),
        () => gone || setProblem(true),
      );
    }
    return () => {
      gone = true;
    };
  }, []);
  const choose = (id: DeckId) =>
    chooseDeck(id).then(
      () => setProblem(false),
      () => setProblem(true),
    );
  return (
    <fieldset className="@container">
      <legend className="mb-1.5 text-sm font-medium">Cards</legend>
      <div className="grid grid-cols-2 gap-2 @[26rem]:grid-cols-3 @4xl:grid-cols-6">
        {DECKS.map((deck) => (
          <label
            key={deck.id}
            className="relative cursor-pointer space-y-1.5 rounded-lg border-2 border-transparent bg-muted p-2 has-checked:border-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <input
                type="radio"
                name={name}
                className="size-4 shrink-0 accent-primary outline-none"
                checked={deck.id === chosen}
                onChange={() => void choose(deck.id)}
              />
              {deck.name}
            </span>
            <Sample deck={decks[deck.id]} />
          </label>
        ))}
      </div>
      {problem && (
        <p role="alert" className="mt-1.5 text-sm text-destructive">
          Some cards did not load. Check your connection, then choose them again.
        </p>
      )}
    </fieldset>
  );
}
