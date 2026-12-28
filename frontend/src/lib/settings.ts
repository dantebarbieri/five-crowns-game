import { useCallback, useState } from 'react';

export type Speed = 'slow' | 'normal' | 'fast' | 'instant';

export interface Settings {
  speed: Speed;
  /** Suggested melds, offers to go out, and last-turn warnings. */
  hints: boolean;
}

/** Pause before each bot draw or discard, in milliseconds. */
export const BOT_DELAY: Record<Speed, number> = { slow: 1700, normal: 950, fast: 380, instant: 0 };
/** Card travel. Always shorter than the pause, so it never holds up a turn. */
export const TRAVEL_MS: Record<Speed, number> = { slow: 520, normal: 420, fast: 220, instant: 0 };
/** How long a picture moves for when its card arrives. */
export const PICTURE_MS: Record<Speed, number> = { slow: 900, normal: 760, fast: 300, instant: 0 };

const KEY = 'five-crowns.settings';
const DEFAULTS: Settings = { speed: 'normal', hints: true };

function read(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(read);
  const update = useCallback((change: Partial<Settings>) => {
    setSettings((now) => {
      const next = { ...now, ...change };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // The choice still applies until the page closes.
      }
      return next;
    });
  }, []);
  return [settings, update] as const;
}
