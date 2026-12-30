import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { validateSolution } from '../generator';
import { makeLevel, rulesFor, type Recipe } from '../level';
import { fixedTool, makeRules } from '../rules';
import { legalMoves, solve } from '../solver';
import { fromRequestJson, toRequestJson } from '../solverProtocol';
import { applyMove } from '../step';
import { makeSnapshot, makeTile } from '../tiles';

const snap = (symbols: string) => makeSnapshot([...symbols].map((s, id) => makeTile(id, s)), { wild: 0, remove: 0 });
const symbols = (r: ReturnType<typeof applyMove>): string => r.ok ? r.value.tiles.map((t) => t.symbol).join('') : `reject:${r.reason}`;

describe('fast utsnittslengde', () => {
  it('godtar bare nøyaktig lengde', () => {
    const rules = makeRules(['mirror'], 4);
    expect(symbols(applyMove(rules, snap('ABCDEF'), { type: 'mirror', from: 1, to: 4 }))).toBe('AEDCBF');
    expect(symbols(applyMove(rules, snap('ABCDEF'), { type: 'mirror', from: 1, to: 3 }))).toBe('reject:segmentLength');
    expect(symbols(applyMove(makeRules(['rotate'], 4), snap('ABCDEF'), { type: 'rotate', from: 0, to: 4, dir: 'left' }))).toBe('reject:segmentLength');
  });

  it('løseren foreslår bare lovlige utsnitt', () => {
    expect(legalMoves(makeRules(['mirror'], 3), snap('ABCDE'))).toEqual([0, 1, 2].map((from) => ({ type: 'mirror', from, to: from + 2 })));
    const moves = legalMoves(makeRules(['rotate'], 3), snap('ABCDE'));
    expect(moves).toHaveLength(6);
    expect(moves.every((m) => m.type === 'rotate' && m.to - m.from === 2)).toBe(true);
  });

  it('regelen overlever veien til workeren og endrer svaret', () => {
    const req = (length?: number) => ({ rules: makeRules(['mirror'], length), tiles: snap('ABACBC').tiles, hand: { wild: 0, remove: 0 }, maxMoves: 8, limits: { states: 5000 } });
    const viaWorker = fromRequestJson(toRequestJson(req(4)));
    expect(viaWorker.rules.segmentLength).toBe(4);
    expect(solve(viaWorker)).toEqual(solve(req(4)));
    expect(solve(req(4))).not.toEqual(solve(req()));
    expect('segmentLength' in toRequestJson(req()).rules).toBe(false);
  });
});

describe('ett verktøy med fast lengde per brett', () => {
  it('avviser flere flytteverktøy sammen, og lengder uten mening', () => {
    expect(() => makeRules(['swap', 'mirror'], 4)).toThrow('Bytt');
    expect(() => makeRules(['rotate', 'mirror'], 4)).toThrow('ikke begge');
    for (const length of [0, 2, 3.5, 15]) expect(() => makeRules(['mirror'], length)).toThrow('Ugyldig fast lengde');
  });

  it('sier hvilket verktøy som er fast', () => {
    expect(fixedTool(makeRules(['mirror', 'insertWild'], 4))).toEqual({ tool: 'mirror', length: 4 });
    expect(fixedTool(makeRules(['rotate'], 3))).toEqual({ tool: 'rotate', length: 3 });
    expect(fixedTool(makeRules(['swap', 'rotate', 'mirror']))).toBeNull();
    expect(fixedTool(makeRules(['swap'], 4))).toBeNull();
  });
});

describe('generering med fast lengde', () => {
  const recipe: Recipe = {
    id: 'test', lengthRange: [7, 9], alphabet: 4, allowedOps: ['mirror'], segmentLength: 4, movesRange: [2, 6], slack: 4,
    hand: { wild: 0, remove: 0 }, lockedRange: [0, 0], scrambleRange: [3, 7], solverStates: 20_000,
  };

  it('brettet bærer lengden, og både målet og løsningen følger den', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 10_000 }), fc.constantFrom('mirror' as const, 'rotate' as const), fc.integer({ min: 3, max: 5 }),
      fc.integer({ min: 0, max: 1 }), fc.integer({ min: 0, max: 1 }),
      (n, tool, segmentLength, hand, locked) => {
        const level = makeLevel({ ...recipe, allowedOps: [tool, ...(hand > 0 ? ['insertWild' as const, 'remove' as const] : [])],
          segmentLength, movesRange: [1, 5], hand: { wild: hand, remove: hand }, lockedRange: [locked, locked] }, { id: `fast-${n}`, contentVersion: 1, attempts: 10 });
        if (level === null) return;
        expect(level.segmentLength).toBe(segmentLength);
        expect(rulesFor(level).segmentLength).toBe(segmentLength);
        expect(validateSolution(rulesFor(level), level)).toBe(true);
        for (const move of level.solution) if (move.type === 'mirror' || move.type === 'rotate') expect(move.to - move.from + 1).toBe(segmentLength);
        expect(level.target).toBeLessThanOrEqual(level.solution.length);
      }), { numRuns: 60 });
  });

  it('finner brett også når rekken er like lang som utsnittet, og gir opp når den er kortere', () => {
    const make = (length: number) => makeLevel({ ...recipe, allowedOps: ['rotate'], lengthRange: [length, length], movesRange: [1, 4] }, { id: 'kort', contentVersion: 1 });
    expect(make(4)).not.toBeNull();
    expect(makeLevel({ ...recipe, lengthRange: [3, 3], movesRange: [1, 4] }, { id: 'kort', contentVersion: 1 })).toBeNull();
  });

  it('introkravet gjelder også med fast lengde', () => {
    const level = makeLevel({ ...recipe, allowedOps: ['mirror', 'remove'], hand: { wild: 0, remove: 1 }, movesRange: [2, 3] }, { id: 'intro', contentVersion: 1, introOf: 'mirror', attempts: 500, requireExact: true });
    if (level === null) throw new Error('fant ikke introbrett');
    expect(solve({ rules: makeRules(['remove']), tiles: level.tiles, hand: level.hand, maxMoves: level.target, limits: { states: 20_000 } }).status).toBe('unreachableWithinBudget');
  });

  it('frie brett får ikke noe lengdefelt', () => {
    const free: Recipe = { ...recipe, movesRange: [1, 3] };
    delete (free as { segmentLength?: number }).segmentLength;
    const level = makeLevel(free, { id: 'fri', contentVersion: 1 });
    expect(level).not.toBeNull();
    expect(level !== null && 'segmentLength' in level).toBe(false);
  });
});
