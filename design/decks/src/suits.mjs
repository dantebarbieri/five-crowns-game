import { starPath } from './lib.mjs'
// Suit symbols in a box of about 100 by 100, centered on 0,0. Each deck has its own set.

/** Ruler and compass: straight edges and arcs only. */
export const geometric = {
  spades: 'M0-50L42 4A24.5 24.5 0 0 1 9 34L19 50H-19L-9 34A24.5 24.5 0 0 1-42 4Z',
  hearts: 'M0 46L-41 5A28.99 28.99 0 0 1 0-36A28.99 28.99 0 0 1 41 5Z',
  diamonds: 'M0-50L35 0L0 50L-35 0Z',
  clubs: 'M-17-14A24 24 0 1 1 17-14A23 23 0 1 1 9 30L17 50H-17L-9 30A23 23 0 1 1-17-14Z',
  stars: starPath(5, 52, 21, 0, 4),
}

/** Slender, with an engraved cut in the middle. */
export const engraved = {
  spades: 'M0-52C5-28 42-10 42 14C42 34 18 38 7 24C7 38 11 46 20 52H-20C-11 46-7 38-7 24C-18 38-42 34-42 14C-42-10-5-28 0-52ZM0-24C-5-10-14-2-14 6C-14 14-4 14 0 8C4 14 14 14 14 6C14-2 5-10 0-24Z',
  hearts: 'M0 50C-8 30-46 14-46-16C-46-46-10-50 0-24C10-50 46-46 46-16C46 14 8 30 0 50ZM0 22C6 12 24 2 24-14C24-28 6-26 0-6C-6-26-24-28-24-14C-24 2-6 12 0 22Z',
  diamonds: 'M0-54C7-26 20-9 38 0C20 9 7 26 0 54C-7 26-20 9-38 0C-20-9-7-26 0-54ZM0-20C-3-9-7-4-14 0C-7 4-3 9 0 20C3 9 7 4 14 0C7-4 3-9 0-20Z',
  clubs: 'M-13-12A23 23 0 1 1 13-12A23 23 0 1 1 6 22C7 38 11 46 20 52H-20C-11 46-7 38-6 22A23 23 0 1 1-13-12ZM0-39A9 9 0 1 0 0-21A9 9 0 1 0 0-39ZM-27-1A9 9 0 1 0-27 17A9 9 0 1 0-27-1ZM27-1A9 9 0 1 0 27 17A9 9 0 1 0 27-1Z',
  stars: starPath(8, 54, 26) + starPath(8, 24, 12),
}

/** Hand-cut and chunky; drawn with a round stroke of the same color. */
export const chunky = {
  spades: 'M0-42C10-22 34-12 34 8C34 24 14 26 5 16L12 42H-12L-5 16C-14 26-34 24-34 8C-34-12-10-22 0-42Z',
  hearts: 'M0 40C-10 26-38 12-38-12C-38-36-8-38 0-16C8-38 38-36 38-12C38 12 10 26 0 40Z',
  diamonds: 'M0-44L30 0L0 44L-30 0Z',
  clubs: 'M-10-10A19 19 0 1 1 10-10A19 19 0 1 1 5 19L11 42H-11L-5 19A19 19 0 1 1-10-10Z',
  stars: starPath(5, 44, 21, 0, 3),
}
