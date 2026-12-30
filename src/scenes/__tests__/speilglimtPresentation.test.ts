import { describe, expect, it } from 'vitest';
import { makeTile } from '../../core/tiles';
import { speilglimtHandLayout, speilglimtInstruction, speilglimtResultLine } from '../speilglimtPresentation';

for (const [width, height] of [[360, 640], [360, 500], [844, 390]] as const) {
  for (const [wild, remove] of [[false, false], [true, false], [false, true], [true, true]] as const) {
    it(`holder knappene i hånden atskilt på ${width}x${height}, kort ${wild}/${remove}`, () => {
      const hand = speilglimtHandLayout(width, height, wild, remove);
      const boxes = [hand.glimt, hand.undo, hand.reset, ...hand.cards.map((card) => card.box)];
      expect(hand.cards.map((card) => card.kind)).toEqual([...(wild ? ['wild'] : []), ...(remove ? ['remove'] : [])]);
      for (const [index, box] of boxes.entries()) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBe(44);
        expect(box.x - box.width / 2).toBeGreaterThanOrEqual(8);
        expect(box.x + box.width / 2).toBeLessThanOrEqual(width - 8);
        expect(box.y - box.height / 2).toBeGreaterThanOrEqual(height - 120);
        expect(box.y + box.height / 2).toBeLessThanOrEqual(height - 8);
        for (const other of boxes.slice(index + 1)) {
          expect(Math.abs(box.x - other.x) >= (box.width + other.width) / 2 + 7 || Math.abs(box.y - other.y) >= (box.height + other.height) / 2 + 7).toBe(true);
        }
      }
    });
  }
}

describe('konkret hjelp uten å utføre kommandoen', () => {
  const tiles = [makeTile(70, 'A'), makeTile(10, 'B'), makeTile(90, 'A'), makeTile(20, 'C')];
  it('markerer naboene som faktisk skal byttes', () => {
    expect(speilglimtInstruction({ type: 'swap', a: 1, b: 2 }, tiles)).toMatchObject({ text: 'Bytt de to markerte brikkene.', indices: [1, 2], gap: null, glyph: '⇄' });
  });
  it('bruker segmentmenyens glyfer og retning for utsnitt', () => {
    expect(speilglimtInstruction({ type: 'rotate', from: 1, to: 3, dir: 'left' }, tiles)).toMatchObject({ short: 'Roter markert: ⟲ Venstre', indices: [1, 2, 3], glyph: '⟲' });
    expect(speilglimtInstruction({ type: 'rotate', from: 0, to: 2, dir: 'right' }, tiles).text).toContain('⟳ Høyre');
  });
  it('markerer hele rekken når alt skal roteres', () => {
    expect(speilglimtInstruction({ type: 'rotate', from: 0, to: 3, dir: 'right' }, tiles)).toMatchObject({ indices: [0, 1, 2, 3], short: 'Roter markert: ⟳ Høyre' });
  });
  it('beskriver speiling og jokerens gap', () => {
    expect(speilglimtInstruction({ type: 'mirror', from: 1, to: 3 }, tiles)).toMatchObject({ indices: [1, 2, 3], glyph: '⇋' });
    expect(speilglimtInstruction({ type: 'insertWild', at: 2 }, tiles)).toMatchObject({ indices: [], gap: 2 });
  });
  it('finner fjernbrikken på ID, ikke posisjon', () => {
    expect(speilglimtInstruction({ type: 'remove', tileId: 90 }, tiles)).toMatchObject({ text: 'Dra den markerte brikken til Fjern.', indices: [2], gap: null });
  });
});

describe('resultatopptjening', () => {
  it('forklarer det første glimtet når det tjenes', () => {
    expect(speilglimtResultLine(3, 1, false, true)).toBe('Speilglimt · 1 · nytt! Det viser neste trekk');
    expect(speilglimtResultLine(6, 2, false, true)).toBe('Speilglimt · 2 · nytt!');
  });
  it('kaller ikke glimtet nytt når et løst brett spilles igjen', () => {
    expect(speilglimtResultLine(3, 1, false, false)).toBe('Speilglimt · 1 · 0/3 til neste');
  });
  it('viser restfremdrift og separat saldo etter bruk', () => {
    expect(speilglimtResultLine(5, 0, true, true)).toBe('Speilglimt · 0 · løst med hjelp · 2/3 til neste');
  });
  it('lover ikke et glimt nummer 31', () => {
    expect(speilglimtResultLine(90, 7, false, false)).toBe('Speilglimt · 7 · alle opptjent');
    expect(speilglimtResultLine(89, 7, false, true)).toBe('Speilglimt · 7 · 2/3 til neste');
  });
});
