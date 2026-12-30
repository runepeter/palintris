import { describe, expect, it } from 'vitest';
import { ALL_OPS, type OpName } from '../../core/rules';
import { pitchFor, slotPose, toArc, type ArcPoint } from '../arc';
import { BoardGestures } from '../gestures';

const COUNT = 7;
const PITCH = pitchFor(COUNT);
const at = (slot: number, dx = 0, dy = 0): ArcPoint => {
  const p = toArc(slotPose(slot, COUNT));
  return { ...p, along: p.along + dx, y: p.y + dy };
};
const setup = (ops: readonly OpName[] = ALL_OPS): BoardGestures =>
  new BoardGestures({ count: () => COUNT, allowed: () => new Set(ops) });
const tap = (g: BoardGestures, slot: number, hand: 'left' | 'right' = 'right') => {
  g.grab(hand, slot, at(slot));
  return g.release(hand);
};

describe('én hånd', () => {
  it('bytter når steinen slippes over naboen', () => {
    const g = setup();
    g.grab('right', 2, at(2));
    g.move('right', at(3));
    expect(g.preview).toEqual({ kind: 'swap', from: 2, to: 3 });
    expect(g.release('right')).toEqual({ type: 'swap', a: 2, b: 3 });
  });

  it('sender også et for langt bytte til kjernen, så avvisningen kan forklares', () => {
    const g = setup();
    g.grab('right', 1, at(1));
    g.move('right', at(4));
    expect(g.release('right')).toEqual({ type: 'swap', a: 1, b: 4 });
  });

  it('legger steinen tilbake uten trekk når den slippes utenfor rekken', () => {
    const g = setup();
    g.grab('right', 2, at(2));
    g.move('right', at(3, 0, 0.4));
    expect(g.release('right')).toBe('dropped');
    expect(g.selection).toBeNull();
  });

  it('regner ikke en runde ut og tilbake som et trykk', () => {
    const g = setup();
    g.grab('right', 2, at(2));
    g.move('right', at(3));
    g.move('right', at(2));
    expect(g.release('right')).toBe('dropped');
    expect(g.selection).toBeNull();
  });

  it('bytter ved trykk på to naboer', () => {
    const g = setup(['swap']);
    expect(tap(g, 2)).toBeNull();
    expect(g.selection).toEqual({ from: 2, to: 2 });
    expect(tap(g, 1)).toEqual({ type: 'swap', a: 2, b: 1 });
    expect(g.selection).toBeNull();
  });

  it('velger utsnitt ved trykk på begge ender, og utfører valgt handling', () => {
    const g = setup();
    tap(g, 5);
    expect(tap(g, 2)).toBeNull();
    expect(g.selection).toEqual({ from: 2, to: 5 });
    expect(g.act('mirror')).toEqual({ type: 'mirror', from: 2, to: 5 });
    expect(g.selection).toBeNull();
  });

  it('slipper steinen den andre hånden holder når en knapp flytter rekken', () => {
    const g = setup();
    tap(g, 5);
    tap(g, 2);
    g.grab('left', 4, at(4));
    expect(g.act('mirror')).not.toBeNull();
    expect(g.held).toEqual([]);
  });

  it('opphever valget ved nytt trykk på samme stein', () => {
    const g = setup();
    tap(g, 5);
    tap(g, 5);
    expect(g.selection).toBeNull();
  });

  it('gir kjernen et ulovlig bytte når brettet ikke har utsnittsverktøy', () => {
    const g = setup(['swap']);
    tap(g, 0);
    expect(tap(g, 4)).toEqual({ type: 'swap', a: 0, b: 4 });
  });
});

describe('to hender', () => {
  const holdEnds = (g: BoardGestures): void => {
    g.grab('left', 1, at(1));
    g.grab('right', 5, at(5));
  };

  it('speiler når endene vris som et ratt', () => {
    for (const sign of [1, -1]) {
      const g = setup();
      holdEnds(g);
      const mid = at(3);
      const r = 2 * PITCH;
      const a = (sign * 50 * Math.PI) / 180;
      g.move('left', { ...mid, along: mid.along - r * Math.cos(a), y: mid.y - r * Math.sin(a) });
      g.move('right', { ...mid, along: mid.along + r * Math.cos(a), y: mid.y + r * Math.sin(a) });
      expect(g.preview).toEqual({ kind: 'segment', from: 1, to: 5, action: 'mirror' });
      expect(g.release('left')).toEqual({ type: 'mirror', from: 1, to: 5 });
    }
  });

  it('roterer i retningen begge hender skyver', () => {
    for (const [dx, dir] of [[-PITCH, 'left'], [PITCH, 'right']] as const) {
      const g = setup();
      holdEnds(g);
      g.move('left', at(1, dx));
      g.move('right', at(5, dx));
      expect(g.release('right')).toEqual({ type: 'rotate', from: 1, to: 5, dir });
    }
  });

  it('roterer ikke når bare den ene hånden flyttes', () => {
    const g = setup();
    holdEnds(g);
    g.move('right', at(5, PITCH * 2));
    expect(g.preview).toEqual({ kind: 'segment', from: 1, to: 5, action: null });
  });

  it('beholder utsnittet valgt når endene slippes uten bevegelse', () => {
    const g = setup();
    holdEnds(g);
    expect(g.release('left')).toBeNull();
    expect(g.selection).toEqual({ from: 1, to: 5 });
  });

  it('gir bare ett trekk selv om hendene slipper hver for seg', () => {
    const g = setup();
    holdEnds(g);
    g.move('left', at(1, PITCH));
    g.move('right', at(5, PITCH));
    expect(g.release('left')).not.toBeNull();
    g.move('right', at(4));
    expect(g.release('right')).toBeNull();
    expect(g.held).toEqual([]);
  });

  it('sender speiling til kjernen også når brettet mangler verktøyet, så grunnen kan vises', () => {
    const g = setup(['swap', 'rotate']);
    holdEnds(g);
    g.move('left', at(1, 0, -0.09));
    g.move('right', at(5, 0, 0.09));
    expect(g.release('left')).toEqual({ type: 'mirror', from: 1, to: 5 });
  });

  it('krever ikke større armbevegelse for et langt utsnitt', () => {
    const g = setup();
    g.grab('left', 0, at(0));
    g.grab('right', 6, at(6));
    g.move('left', at(0, 0, 0.085));
    g.move('right', at(6, 0, -0.085));
    expect(g.release('left')).toEqual({ type: 'mirror', from: 0, to: 6 });
  });

  it('sier fra når brettet ikke har utsnitt, og beholder første grep', () => {
    const g = setup(['swap']);
    expect(g.grab('left', 1, at(1))).toBe('held');
    expect(g.grab('right', 5, at(5))).toBe('noSegment');
    g.move('left', at(2));
    expect(g.release('left')).toEqual({ type: 'swap', a: 1, b: 2 });
  });

  it('lar ikke begge hender ta samme stein', () => {
    const g = setup();
    g.grab('left', 1, at(1));
    expect(g.grab('right', 1, at(1))).toBe('taken');
  });
});

it('avbrudd slipper alt uten trekk, også når hånden åpnes etterpå', () => {
  const g = setup();
  g.grab('left', 1, at(1));
  g.grab('right', 5, at(5));
  g.move('left', at(1, PITCH));
  g.move('right', at(5, PITCH));
  g.cancel();
  expect(g.release('left')).toBeNull();
  expect(g.release('right')).toBeNull();
  expect(g.selection).toBeNull();
  expect(g.preview).toBeNull();
});

describe('fast lengde', () => {
  const fixed = (length: number): BoardGestures =>
    new BoardGestures({ count: () => COUNT, allowed: () => new Set<OpName>(['mirror']), segmentLength: () => length });

  it('ett trykk velger utsnittet rundt steinen, og nytt trykk flytter det', () => {
    const g = fixed(4);
    expect(tap(g, 0)).toBeNull();
    expect(g.selection).toEqual({ from: 0, to: 3 });
    expect(tap(g, 6)).toBeNull();
    expect(g.selection).toEqual({ from: 3, to: 6 });
    expect(g.act('mirror')).toEqual({ type: 'mirror', from: 3, to: 6 });
  });

  it('to hender gir alltid riktig lengde, og nøyaktig utsnittet når de tar endene', () => {
    for (const length of [3, 4, 5]) for (let a = 0; a < COUNT; a++) for (let b = a + 1; b < COUNT; b++) {
      const g = fixed(length);
      g.grab('left', a, at(a));
      g.grab('right', b, at(b));
      const p = g.preview;
      if (p === null) throw new Error('mangler forhåndsvisning');
      expect(p.to - p.from + 1).toBe(length);
      if (b - a + 1 === length) expect(p).toMatchObject({ from: a, to: b });
    }
  });
});
