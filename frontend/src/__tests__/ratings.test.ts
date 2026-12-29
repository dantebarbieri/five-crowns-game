import { readFileSync } from 'node:fs';
import { aheadOfGreedy, LEVELS, levelOf, skill } from '@/lib/ratings';
import { loadEngine, ruleSets } from '@/lib/engine';

beforeAll(async () => {
  await loadEngine(readFileSync('pkg/five_crowns_wasm_bg.wasm'));
});

test('a rating of 1500 is even with Greedy, and 100 points are worth about 60 games in 100', () => {
  expect(aheadOfGreedy(1500)).toBe(0.5);
  expect(aheadOfGreedy(1600)).toBeCloseTo(0.6, 1);
});

test('levels start at their cutoff, and an unrated bot is a beginner', () => {
  for (const { name, from } of LEVELS.slice(1)) {
    expect(levelOf(from)).toBe(name);
    expect(levelOf(from - 1)).not.toBe(name);
  }
  expect(levelOf(null)).toBe('Beginner');
});

test('every bot has a level under each rule set, and only Random has no rating', () => {
  for (const { id, strategies } of ruleSets()) {
    expect(strategies.filter((s) => s.rating === null).map((s) => s.name)).toEqual(['Random']);
    expect(strategies.find((s) => s.name === 'Greedy')!.rating).toBe(1500);
    for (const s of strategies) expect(skill(s.name, id)).toMatch(/^(Beginner|Easy|Medium|Hard|Expert), /);
  }
  expect(skill('Dumper', 'standard')).not.toBe(skill('Dumper', 'aunt_janet'));
});
