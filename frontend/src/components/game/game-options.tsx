import { DeckPicker } from '@/components/cards/deck-picker';
import { Choice } from '@/components/ui/field';
import type { Settings, Speed } from '@/lib/settings';

export const SPEEDS: { value: Speed; label: string }[] = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
  { value: 'instant', label: 'Instant' },
];

export function GameOptions({
  settings,
  update,
  online,
}: {
  settings: Settings;
  update: (change: Partial<Settings>) => void;
  /** An online table, and whether it allows hints. */
  online?: 'hints' | 'no-hints';
}) {
  return (
    <div className="space-y-4">
      <Choice
        label={online ? 'Card movement' : 'Bot speed'}
        value={settings.speed}
        options={SPEEDS}
        onChange={(speed) => update({ speed })}
      />
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-primary"
          checked={settings.hints && online !== 'no-hints'}
          disabled={online === 'no-hints'}
          onChange={(e) => update({ hints: e.target.checked })}
        />
        <span>
          <span className="block text-sm font-medium">Hints</span>
          <span className="block text-sm text-muted-foreground">
            {online === 'no-hints'
              ? 'Hints are off at this table.'
              : 'Suggest melds, say when your hand can go out, and warn you before a last turn that leaves more points than it needs to.'}
          </span>
        </span>
      </label>
      <DeckPicker />
    </div>
  );
}
