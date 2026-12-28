import { useMemo, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { GameBoard } from '@/components/game/game-board';
import { Button } from '@/components/ui/button';
import lessons from '@/fixtures/lessons.json';
import { LocalGame } from '@/lib/engine';
import type { GameView } from '@/types';

const SETTINGS = { speed: 'slow', hints: true } as const;

/** A real game, stopped at a useful moment for the reader to finish the round. */
export function Lesson({
  name,
  coach,
  ending,
}: {
  name: keyof typeof lessons;
  coach: (view: GameView) => ReactNode;
  ending: (view: GameView) => ReactNode;
}) {
  const [attempt, setAttempt] = useState(0);
  const game = useMemo(() => LocalGame.load(JSON.stringify(lessons[name])), [name, attempt]);
  const again = (
    <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
      <RotateCcw aria-hidden /> Play it again
    </Button>
  );
  return (
    <div className="flex flex-col overflow-hidden rounded-xl" data-lesson={name}>
      <GameBoard
        key={attempt}
        game={game}
        settings={SETTINGS}
        coach={coach}
        roomy
        lessonEnd={(view) => (
          <div className="space-y-3 text-felt-foreground">
            <p>{ending(view)}</p>
            {again}
          </div>
        )}
      />
    </div>
  );
}
