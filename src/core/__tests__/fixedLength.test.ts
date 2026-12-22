import { describe, expect, it } from 'vitest';
import { makeRules } from '../rules';
import { legalMoves, solve } from '../solver';
import { fromRequestJson, toRequestJson } from '../solverProtocol';
import { applyMove } from '../step';
import { makeSnapshot, makeTile } from '../tiles';

const snap = (symbols: string) => makeSnapshot([...symbols].map((s, id) => makeTile(id, s)), { wild: 0, remove: 0 });
const symbols = (r: ReturnType<typeof applyMove>): string => r.ok ? r.value.tiles.map((t) => t.symbol).join('') : `reject:${r.reason}`;

describe('fast utsnittslengde', () => {
  it('godtar bare nøyaktig lengde', () => {
    const rules = makeRules(['mirror', 'rotate'], 4);
    expect(symbols(applyMove(rules, snap('ABCDEF'), { type: 'mirror', from: 1, to: 4 }))).toBe('AEDCBF');
    expect(symbols(applyMove(rules, snap('ABCDEF'), { type: 'mirror', from: 1, to: 3 }))).toBe('reject:segmentLength');
    expect(symbols(applyMove(rules, snap('ABCDEF'), { type: 'rotate', from: 0, to: 4, dir: 'left' }))).toBe('reject:segmentLength');
  });

  it('løseren foreslår bare lovlige utsnitt', () => {
    const moves = legalMoves(makeRules(['mirror', 'rotate'], 3), snap('ABCDE'));
    expect(moves).toHaveLength(9);
    expect(moves.every((m) => (m.type === 'mirror' || m.type === 'rotate') && m.to - m.from === 2)).toBe(true);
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
