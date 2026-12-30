import { describe, expect, it } from 'vitest';
import { placeResultRows, portalBox, resultFrame, type ResultRow } from '../resultLayout';

type Key = 'title' | 'goal' | 'unlock' | 'best';
const rowsFor = (landscape: boolean, unlock: boolean): ResultRow<Key>[] => [
  ...(landscape ? [] : [{ key: 'title' as const, height: 38 }]),
  { key: 'goal', height: 22, drop: 'last' },
  ...(unlock ? [{ key: 'unlock' as const, height: 42 }] : []),
  { key: 'best', height: 18, drop: 'first' },
];

describe('resultatskjermen holder teksten utenfor portalen', () => {
  for (const [w, h] of [[360, 640], [390, 844], [844, 390], [1440, 900]] as const) for (const unlock of [false, true]) {
    it(`${w}x${h} åpning=${unlock}`, () => {
      const frame = resultFrame(w, h);
      const portal = portalBox(w, h);
      const rows = rowsFor(frame.landscape, unlock);
      const placed = placeResultRows(frame, rows);
      expect(placed.has('goal')).toBe(true);
      expect(placed.has('unlock')).toBe(unlock);
      if (!unlock) expect(placed.has('best')).toBe(true);
      const edges = rows.flatMap((row) => { const y = placed.get(row.key); return y === undefined ? [] : [{ top: y - row.height / 2, bottom: y + row.height / 2 }]; });
      expect(Math.max(...edges.map((e) => e.bottom))).toBeLessThanOrEqual(frame.rowsBottom + .001);
      if (frame.landscape) {
        expect(frame.summaryX + frame.summaryWidth / 2).toBeLessThan(portal.left);
        expect(Math.min(...edges.map((e) => e.top))).toBeGreaterThanOrEqual(frame.rowsMinTop - .001);
      } else {
        expect(frame.eyebrowY + 6).toBeLessThan(portal.top);
        // Med banner på den laveste telefonen kan luften over tittelen berøre spissen, men ikke mer.
        expect(Math.min(...edges.map((e) => e.top))).toBeGreaterThanOrEqual(portal.bottom - (unlock && h === 640 ? 20 : .001));
      }
    });
  }

  it('viser verdensåpningen framfor trekktallet når vinduet er svært lavt', () => {
    const frame = resultFrame(360, 500);
    const placed = placeResultRows(frame, rowsFor(false, true));
    expect([...placed.keys()]).toEqual(['title', 'unlock']);
    // Knappen starter 6 px under rowsBottom.
    expect((placed.get('unlock') ?? 0) + 19).toBeLessThanOrEqual(frame.rowsBottom + 6);
  });
});
