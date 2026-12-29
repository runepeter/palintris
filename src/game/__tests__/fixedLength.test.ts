import { describe, expect, it } from 'vitest';
import { apply, createBoard } from '../../core/board';
import type { MoveCommand } from '../../core/commands';
import { isPalindrome } from '../../core/palindrome';
import { solve } from '../../core/solver';
import type { GestureEnv, PointerEvt, Target } from '../gestures';
import { fixedWindow, GestureMachine } from '../gestures';
import { KeyboardController } from '../keyboard';
import { FastLengdeMode, FAST_LENGDE_LEVELS, movesNeeded } from '../modes/fastlengde';

const env = (count: number, length: number): GestureEnv => ({
  count: () => count, isLocked: () => false, hasWild: () => false, canRemove: () => false, canSegment: () => true, segmentLength: () => length,
});
const tile = (index: number): Target => ({ kind: 'tile', index });
const ev = (type: PointerEvt['type'], target: Target, t = 0): PointerEvt => ({ type, target, x: 0, y: 0, t });

describe('ramme med fast lengde', () => {
  it('holder seg innenfor rekken og dekker alltid brikken det pekes på', () => {
    for (const length of [3, 4]) for (let i = 0; i < 8; i++) {
      const w = fixedWindow(i, 8, length);
      expect(w.to - w.from + 1).toBe(length);
      expect(w.from).toBeGreaterThanOrEqual(0);
      expect(w.to).toBeLessThan(8);
      expect(i >= w.from && i <= w.to).toBe(true);
    }
  });

  it('trykk viser rammen med en gang, drag flytter den, slipp åpner valget', () => {
    const m = new GestureMachine(env(8, 4));
    m.handle(ev('down', tile(0)));
    expect(m.state).toEqual({ name: 'segment', anchor: 0, end: 3 });
    m.handle(ev('move', tile(5)));
    expect(m.state).toEqual({ name: 'segment', anchor: 4, end: 7 });
    m.handle(ev('up', { kind: 'none' }));
    expect(m.state).toEqual({ name: 'menu', from: 4, to: 7 });
    expect(m.handle(ev('down', { kind: 'menu', action: 'mirror' }))).toEqual([{ type: 'segment', from: 4, to: 7, action: 'mirror' }]);
  });

  it('nytt trykk på brettet flytter rammen i stedet for bare å lukke valget', () => {
    const m = new GestureMachine(env(8, 3));
    m.handle(ev('down', tile(1)));
    m.handle(ev('up', tile(1)));
    m.handle(ev('down', tile(6)));
    expect(m.state).toEqual({ name: 'segment', anchor: 5, end: 7 });
    m.handle(ev('up', tile(6)));
    m.handle(ev('down', { kind: 'none' }));
    expect(m.state.name).toBe('idle');
  });

  it('tastaturet flytter samme ramme og kan gjenta trekket', () => {
    const k = new KeyboardController(env(6, 4));
    const press = (code: 'ArrowRight' | 'ArrowLeft' | 'KeyW' | 'Space'): unknown => k.handle({ code, shift: false });
    press('ArrowRight');
    expect(k.state.segment).toEqual({ anchor: 0, end: 3 });
    press('ArrowRight');
    expect(k.state.segment).toEqual({ anchor: 1, end: 4 });
    for (let i = 0; i < 4; i++) press('ArrowRight');
    expect(k.state.segment).toEqual({ anchor: 2, end: 5 });
    expect(press('Space')).toEqual([]);
    expect(press('KeyW')).toEqual([{ type: 'segment', from: 2, to: 5, action: 'mirror' }]);
    expect(press('KeyW')).toEqual([{ type: 'segment', from: 2, to: 5, action: 'mirror' }]);
  });

  it('Escape flytter ikke rammen', () => {
    const k = new KeyboardController(env(8, 4));
    const press = (code: 'ArrowRight' | 'Escape' | 'Space'): unknown => k.handle({ code, shift: false });
    for (let i = 0; i < 4; i++) press('ArrowRight');
    expect(k.state.segment).toEqual({ anchor: 3, end: 6 });
    press('Escape');
    press('Space');
    expect(k.state.segment).toEqual({ anchor: 3, end: 6 });
  });
});

describe('ramme sammen med lås og hånd', () => {
  const hand = (over: Partial<GestureEnv> = {}): GestureMachine => new GestureMachine({ ...env(8, 4), hasWild: () => true, canRemove: () => true, ...over });
  const at = (type: PointerEvt['type'], target: Target, x: number, y: number): PointerEvt => ({ type, target, x, y, t: 0 });
  const REMOVE: Target = { kind: 'hand', item: 'remove' };
  const NONE: Target = { kind: 'none' };

  it('et trykk på en låst brikke forklarer låsen i stedet for å vise en ramme som aldri er lovlig', () => {
    const m = hand({ isLocked: (i) => i === 3 });
    expect(m.handle(ev('down', tile(3)))).toEqual([{ type: 'hint', reason: 'locked' }]);
    expect(m.state.name).toBe('idle');
  });

  it('drar brikken ut av rekken og ned i Fjern', () => {
    const m = hand();
    m.handle(at('down', tile(5), 100, 100));
    m.handle(at('move', NONE, 100, 160));
    expect(m.state).toEqual({ name: 'dragTile', index: 5, x: 100, y: 160 });
    m.handle(at('move', REMOVE, 120, 300));
    expect(m.handle(at('up', REMOVE, 120, 300))).toEqual([{ type: 'remove', index: 5 }]);
    expect(m.state.name).toBe('idle');
  });

  it('mellomrommet mellom to brikker løfter ikke brikken', () => {
    const m = hand();
    m.handle(at('down', tile(0), 0, 0));
    m.handle(at('move', NONE, 40, 0));
    expect(m.state).toEqual({ name: 'segment', anchor: 0, end: 3 });
    m.handle(at('move', tile(4), 80, 0));
    m.handle(at('move', NONE, 120, 0));
    expect(m.state).toEqual({ name: 'segment', anchor: 3, end: 6 });
  });

  it('en løftet brikke blir til ramme igjen over brettet, aldri et nabobytte', () => {
    const m = hand();
    m.handle(at('down', tile(2), 0, 0));
    m.handle(at('move', NONE, 0, 90));
    expect(m.handle(at('up', tile(3), 60, 0))).toEqual([]);
    expect(m.state).toEqual({ name: 'menu', from: 2, to: 5 });
  });

  it('uten Fjern hører hele draget til rammen', () => {
    const m = hand({ canRemove: () => false });
    m.handle(at('down', tile(5), 100, 100));
    m.handle(at('move', NONE, 100, 400));
    expect(m.state.name).toBe('segment');
  });

  it('jokeren kan dras eller trykkes inn, også rett etter en ramme', () => {
    const m = hand();
    const wild: Target = { kind: 'hand', item: 'wild' };
    m.handle(ev('down', tile(1)));
    m.handle(ev('up', tile(1)));
    m.handle(ev('down', wild));
    m.handle(ev('move', { kind: 'gap', at: 8 }));
    expect(m.handle(ev('up', { kind: 'gap', at: 8 }))).toEqual([{ type: 'insertWild', at: 8 }]);
    m.handle(ev('down', wild));
    m.handle(ev('up', wild));
    expect(m.state.name).toBe('wildArmed');
    expect(m.handle(ev('down', { kind: 'gap', at: 0 }))).toEqual([{ type: 'insertWild', at: 0 }]);
    expect(hand({ hasWild: () => false }).handle(ev('down', wild))).toEqual([{ type: 'hint', reason: 'handEmpty' }]);
  });

  it('Shift og pil når hver brikke med J og X uten å flytte rammen', () => {
    const k = new KeyboardController({ ...env(6, 4), hasWild: () => true, canRemove: () => true });
    k.handle({ code: 'ArrowRight', shift: false });
    for (let i = 0; i < 9; i++) k.handle({ code: 'ArrowRight', shift: true });
    expect(k.state).toEqual({ cursor: 5, selected: null, segment: { anchor: 0, end: 3 } });
    expect(k.handle({ code: 'KeyX', shift: false })).toEqual([{ type: 'remove', index: 5 }]);
    expect(k.handle({ code: 'KeyJ', shift: false })).toEqual([{ type: 'insertWild', at: 5 }]);
  });
});

describe('prøvebrettene', () => {
  const mode = new FastLengdeMode();

  it('har ulike brett med ett flytteverktøy hver, og stigende mål per verktøy på de ti første', () => {
    const canon = (s: string): string => {
      const code = (t: string): string => [...t].map((c) => t.indexOf(c)).join(',');
      return [code(s), code([...s].reverse().join(''))].sort().join('|');
    };
    const plain = FAST_LENGDE_LEVELS.slice(0, 10);
    expect(new Set(FAST_LENGDE_LEVELS.map((l) => canon(l.symbols))).size).toBe(FAST_LENGDE_LEVELS.length);
    for (const tool of ['mirror', 'rotate'] as const) {
      const targets = plain.filter((l) => l.tool === tool).map((l) => l.target);
      expect(targets).toEqual([...targets].sort());
      expect(targets).toHaveLength(5);
    }
  });

  it.each(FAST_LENGDE_LEVELS.map((l) => l.id))('%s har ekte minimum som mål og kan løses innenfor budsjettet', (id) => {
    const level = mode.load(id);
    if (level === null) throw new Error(id);
    expect([...level.rules.allowedOps].filter((op) => op === 'swap' || op === 'rotate' || op === 'mirror')).toHaveLength(1);
    const moves: MoveCommand[] = [];
    let board = createBoard(level.tiles, level.hand);
    while (!isPalindrome(board.tiles)) {
      const res = solve({ rules: level.rules, tiles: board.tiles, hand: board.hand, maxMoves: level.budget - moves.length, limits: { states: 50000 }, includeFirstMove: true });
      if (res.status !== 'solved' || res.firstMove === undefined) throw new Error(`${id}: ${res.status}`);
      const next = apply(level.rules, board, res.firstMove);
      if (!next.ok) throw new Error(next.reason);
      board = next.value;
      moves.push(res.firstMove);
    }
    expect(moves).toHaveLength(level.target);
  });

  it('regner ut hvor mange trekk som trengs', () => {
    const level = mode.load('fast-05');
    if (level === null) throw new Error('fast-05');
    expect(movesNeeded(level.rules, level)).toBe(5);
  });

  it('går videre til neste brett og stopper etter det siste', () => {
    expect(mode.onSolved('fast-01', 2)).toMatchObject({ stars: 3, nextLevelId: 'fast-02', nextUnlocked: true });
    expect(mode.onSolved('fast-13', 9)).toMatchObject({ nextLevelId: null, nextUnlocked: false });
    expect(mode.load('')?.id).toBe('fast-01');
    expect(mode.load('ukjent')).toBeNull();
  });
});
