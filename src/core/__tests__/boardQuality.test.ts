import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { hasRealChoice, outsideInMoves, patternKey } from '../boardQuality';
import { makeLevel, rulesFor, type Recipe } from '../level';
import { makeRules } from '../rules';
import { solve } from '../solver';
import { tilesFromString } from '../tiles';

const key = (s: string): string => patternKey(tilesFromString(s));
const NO_HAND = { wild: 0, remove: 0 };

describe('patternKey', () => {
  it('er lik for andre farger og speilvendt brett', () => {
    expect(key('AABCB')).toBe(key('DDACA'));
    expect(key('AABCB')).toBe(key('BCBAA'));
  });

  it('skiller ulike mønstre, låser og jokere', () => {
    expect(new Set(['AABB', 'ABAB', 'aABB', 'AABb', 'AaBB', '*ABB'].map(key)).size).toBe(5);
    expect(key('aABB')).toBe(key('BBAa'));
  });

  it('er uendret for alle brett når fargene byttes og rekken snus', () => {
    fc.assert(fc.property(fc.array(fc.constantFrom('A', 'B', 'C', 'D', 'a', 'b', '*'), { minLength: 1, maxLength: 12 }), (symbols) => {
      const swapped = symbols.map((s) => ({ A: 'C', B: 'D', C: 'A', D: 'B', a: 'c', b: 'd' })[s] ?? s);
      expect(key(swapped.reverse().join(''))).toBe(key(symbols.join('')));
    }));
  });
});

describe('outsideInMoves', () => {
  it('finner det samme som løseren når nabobytte er eneste verktøy', () => {
    const rules = makeRules(['swap']);
    expect(outsideInMoves(rules, tilesFromString('ABAB'), NO_HAND, 5)).toBe(1);
    expect(outsideInMoves(rules, tilesFromString('ABBA'), NO_HAND, 5)).toBe(0);
  });

  it('er aldri bedre enn korteste løsning, og gir null over grensen', () => {
    fc.assert(fc.property(fc.shuffledSubarray([...'AABBCCD'], { minLength: 7, maxLength: 7 }), (symbols) => {
      const tiles = tilesFromString(symbols.join(''));
      const rules = makeRules(['mirror'], 4);
      const moves = outsideInMoves(rules, tiles, NO_HAND, 6);
      const best = solve({ rules, tiles, hand: NO_HAND, maxMoves: 6, limits: { states: 50_000 } });
      if (moves !== null) {
        expect(best.status).toBe('solved');
        if (best.status === 'solved') expect(moves).toBeGreaterThanOrEqual(best.moves);
        if (moves > 0) expect(outsideInMoves(rules, tiles, NO_HAND, moves - 1)).toBeNull();
      }
    }), { numRuns: 60 });
  });
});

describe('kvalitetskrav i makeLevel', () => {
  const free: Recipe = { id: 't', lengthRange: [7, 8], alphabet: 4, allowedOps: ['mirror'], movesRange: [3, 3], slack: 4,
    hand: NO_HAND, lockedRange: [0, 0], scrambleRange: [3, 7], solverStates: 50_000 };
  const recipe: Recipe = { ...free, segmentLength: 4 };
  const options = { id: 't-01', contentVersion: 1, attempts: 2000, requireExact: true };

  it('avviser et mønster som er brukt før', () => {
    const first = makeLevel(recipe, options)!;
    const second = makeLevel(recipe, { ...options, previousPatterns: new Set([patternKey(first.tiles)]) })!;
    expect(patternKey(second.tiles)).not.toBe(patternKey(first.tiles));
  });

  it('avviser brett som løses utenfra og inn på målet', () => {
    const level = makeLevel({ ...recipe, resistsOutsideIn: true }, options)!;
    expect(outsideInMoves(rulesFor(level), level.tiles, level.hand, level.target)).toBeNull();
  });

  it('avviser brett som ikke trenger verktøyet', () => {
    const level = makeLevel({ ...free, allowedOps: ['swap', 'mirror'], movesRange: [2, 3], needs: ['mirror'] }, options)!;
    const withoutTool = solve({ rules: makeRules(['swap']), tiles: level.tiles, hand: level.hand, maxMoves: level.target, limits: { states: 50_000 } });
    expect(withoutTool.status).toBe('unreachableWithinBudget');
  });
});

describe('hasRealChoice', () => {
  it('avviser brett der låsen bare gir to plasseringer', () => {
    expect(hasRealChoice(makeRules(['mirror'], 4), tilesFromString('ACCDAdCC'), NO_HAND, 4)).toBe(false);
  });

  it('avviser brett der alle førstetrekk er like gode', () => {
    expect(hasRealChoice(makeRules(['rotate'], 3), tilesFromString('DEBEaDEBEA'), NO_HAND, 5)).toBe(false);
  });
});
