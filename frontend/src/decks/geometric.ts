import type { Suit } from '@/types';
import { starPath } from './draw';

/** Suits by ruler and compass, in a box of about 100 by 100 around 0,0. */
export const geometric: Record<Suit, string> = {
  spades: 'M0-50L42 4A24.5 24.5 0 0 1 9 34L19 50H-19L-9 34A24.5 24.5 0 0 1-42 4Z',
  hearts: 'M0 46L-41 5A28.99 28.99 0 0 1 0-36A28.99 28.99 0 0 1 41 5Z',
  diamonds: 'M0-50L35 0L0 50L-35 0Z',
  clubs: 'M-17-14A24 24 0 1 1 17-14A23 23 0 1 1 9 30L17 50H-17L-9 30A23 23 0 1 1-17-14Z',
  stars: starPath(5, 52, 21, 0, 4),
};
