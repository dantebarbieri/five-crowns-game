import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PlayingCard } from '@/components/cards/playing-card';
import { Button } from '@/components/ui/button';
import { listGames } from '@/lib/saves';
import type { CardCode } from '@/types';

const FAN: CardCode[] = ['K*', 'QH', 'Joker', 'JC', 'KS', 'QD'];

export default function HomeRoute() {
  const [plays, setPlays] = useState<number[]>(FAN.map(() => 0));
  const latest = listGames().find((g) => !g.info.finished);
  return (
    <main className="mx-auto max-w-6xl space-y-10 gutter py-6 sm:py-10">
      <section className="grid grid-cols-1 items-center gap-8 rounded-2xl bg-felt p-5 text-felt-foreground sm:p-10 lg:grid-cols-2">
        <div className="space-y-4">
          <h1 className="font-display text-4xl font-bold text-balance sm:text-6xl">
            Five suits, and the wild card keeps changing
          </h1>
          <p className="max-w-prose">
            Collect books and runs over eleven rounds. Your hand grows by a card each time, and so does the rank that is
            wild. Lowest score wins.
          </p>
          <div className="flex flex-wrap gap-2">
            {latest && (
              <Button asChild size="lg" className="bg-[#f0bd4e] font-semibold text-[#3a2500] hover:bg-[#f7cd6d]">
                <Link to={`/play/${latest.id}`}>Continue round {latest.info.round + 1}</Link>
              </Button>
            )}
            <Button asChild size="lg" variant="secondary">
              <Link to="/play">Play here</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/online">Play online</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/rules">Learn the rules</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/scorecard">Score a table game</Link>
            </Button>
          </div>
        </div>
        {/* Shares of the width, so the fan fits any screen. */}
        <div className="mx-auto flex w-full max-w-[30rem] justify-center pt-2 pb-6">
          {FAN.map((card, i) => (
            <button
              key={card}
              type="button"
              aria-label={`Wake up the ${card === 'Joker' ? 'joker' : 'card'}`}
              className="w-[23%] shrink-0 origin-bottom rounded-md outline-none first:ml-0 hover:z-10 focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-[#9fd8ff]"
              style={{
                marginLeft: i ? '-9.5%' : 0,
                transform: `translateY(${(i - 2.5) ** 2 * 4}px) rotate(${(i - 2.5) * 7}deg)`,
              }}
              onClick={() => setPlays(plays.map((n, at) => (at === i ? n + 1 : n)))}
            >
              <PlayingCard
                key={plays[i]}
                card={card}
                width={120}
                className="!w-full"
                play={plays[i] ? 'drawn' : undefined}
                decorative
              />
            </button>
          ))}
        </div>
      </section>
      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            to: '/play',
            title: 'Play here',
            text: 'Two to seven players on one device: people, bots or a mix. Every game is saved as you go.',
          },
          {
            to: '/online',
            title: 'Play online',
            text: 'Send friends a link and play from anywhere. Bots can fill the empty seats.',
          },
          {
            to: '/rules',
            title: 'Learn by playing',
            text: 'Build melds, use wild cards and take a last turn, with the real game checking your work.',
          },
          {
            to: '/simulator',
            title: 'Pit bots against each other',
            text: 'Run thousands of games, compare rule sets, and replay any of them card by card.',
          },
        ].map(({ to, title, text }) => (
          <Link key={to} to={to} className="group rounded-xl border bg-card p-5 hover:border-ring">
            <h2 className="font-display text-2xl font-bold group-hover:underline">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
