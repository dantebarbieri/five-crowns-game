import { CircleAlert, CircleCheck, Diamond, DoorOpen, Equal, Flame, OctagonX, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Review } from '@/types';

type Move = Review['moves'][number];
export type Grade = Move['grade'];
const icons = {
  Brilliant: [Diamond, 'text-teal-700 dark:text-teal-300'],
  Great: [Flame, 'text-blue-700 dark:text-blue-300'],
  Best: [CircleCheck, 'text-green-700 dark:text-green-300'],
  Close: [Equal, 'text-muted-foreground'],
  Inaccuracy: [CircleAlert, 'text-yellow-800 dark:text-yellow-300'],
  Mistake: [TriangleAlert, 'text-orange-700 dark:text-orange-300'],
  Blunder: [OctagonX, 'text-red-700 dark:text-red-300'],
  'Missed exit': [DoorOpen, 'text-orange-700 dark:text-orange-300'],
} as const;

export function Mark({ grade }: { grade: Grade }) {
  // A room that finished before the server update may still have an ungraded review.
  if (!grade) return <span>Decision</span>;
  const [Icon, color] = icons[grade];
  return <span className={`inline-flex items-center gap-1 font-semibold ${color}`}><Icon className="size-4" aria-hidden />{grade}</span>;
}

export function Filters({ moves, active, select }: { moves: Move[]; active: Grade | null; select: (g: Grade | null) => void }) {
  return <div role="group" aria-label="Filter decisions" className="grid grid-cols-2 gap-1.5">
    {(Object.keys(icons) as Grade[]).map(grade => {
      const count = moves.filter(m => m.grade === grade).length;
      return <Button key={grade} variant={active === grade ? 'secondary' : 'outline'} disabled={!count}
        className="h-auto min-h-11 min-w-0 justify-between gap-1 px-1.5 text-xs whitespace-normal" aria-label={`${grade} ${count}`}
        aria-pressed={active === grade} onClick={() => select(active === grade ? null : grade)}>
        <Mark grade={grade} /><strong>{count}</strong>
      </Button>;
    })}
  </div>;
}

export function compare(m: Move) {
  if (m.grade === 'Missed exit') return 'You could go out for zero points instead of keeping the round open.';
  const costs = `${m.played}: ${m.cost.toFixed(1)} points. ${m.alternative}: ${m.other_cost.toFixed(1)}.`;
  return m.grade === 'Brilliant' ? `More points now, fewer after another draw. ${costs}` : costs;
}

export interface Focus { moves: Move[]; seat: number; filter: Grade | null }

export function Insights({ focus, position, name, go, close }: {
  focus: Focus; position: number; name: string; go: (index: number) => void; close: () => void;
}) {
  const { moves, filter } = focus;
  const before = moves.findLast(m => m.index < position);
  const after = moves.find(m => m.index > position);
  const current = moves.find(m => m.index === position);
  return <section className="rounded-lg border bg-card p-3 text-sm wrap-anywhere" aria-label="Replay insights">
    <div className="flex flex-wrap items-center gap-2">
      <strong className="mr-auto">{name} · {filter ?? 'Decisions'} ({moves.length})</strong>
      <Button variant="outline" disabled={!before} onClick={() => before && go(before.index)}>Previous insight</Button>
      <Button variant="secondary" disabled={!after} onClick={() => after && go(after.index)}>Next insight</Button>
      <Button variant="ghost" size="icon" aria-label="Hide insights" onClick={close}><X /></Button>
    </div>
    <p aria-live="polite" className="mt-1">{current ? <><Mark grade={current.grade} /> · Move {position + 1} · {compare(current)}</> : 'Choose an insight to return to a reviewed move.'}</p>
  </section>;
}
