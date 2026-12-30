import { describe, expect, it } from 'vitest';
import { DAILY_CYCLE, DAILY_PUZZLES, DAILY_RULES, DAILY_TARGETS } from '../../src/content/daily';
import { canonical, distances, recipe } from '../fixedLengthQuality';

describe('listen over dagens brett', () => {
  it('dekker hele perioden med riktig regel, mål og størrelse', () => {
    expect(DAILY_PUZZLES).toHaveLength(DAILY_CYCLE);
    DAILY_PUZZLES.forEach((puzzle, i) => {
      expect(puzzle.rule).toEqual(DAILY_RULES[i % DAILY_RULES.length]);
      expect(puzzle.target).toBe(DAILY_TARGETS[i % 7]);
      expect([9, 10]).toContain(puzzle.symbols.length);
    });
  });

  it('har ingen like brett med samme regel', () => {
    const keys = DAILY_PUZZLES.map((p) => `${p.rule.tool}${p.rule.length} ${canonical(p.symbols)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('har eksakte mål, og pares ikke i mål utenfra og inn', () => {
    const maps = new Map<string, Map<string, number>>();
    for (const { rule, symbols, target } of DAILY_PUZZLES) {
      const key = canonical(symbols);
      const bag = [...key].sort().join('');
      const id = `${rule.tool}${rule.length}${bag}`;
      const dist = maps.get(id) ?? distances(bag, rule);
      maps.set(id, dist);
      expect(dist.get(key), symbols).toBe(target);
      expect(recipe(symbols, rule), symbols).toBeGreaterThan(target);
    }
  }, 60_000);
});
