import { describe, expect, it } from 'vitest';
import { tilesFromString } from '../../core/tiles';
import { activeLevelInWorld, attemptFeedbackText, blitzUrgency, campaignSummary, deadEndTitle, moveFeedback, resultPresentation } from '../feedback';

describe('game feedback', () => {
  it('teller speilpar og finner par som nettopp kom i harmoni', () => {
    const result = moveFeedback(tilesFromString('ABBAAC'), tilesFromString('ABCCBA'), 1);

    expect(result.harmony).toEqual({ matched: 3, total: 3 });
    expect(result.gained).toBe(3);
    expect(result.flow).toBe(2);
    expect(result.newMatchedIndexes).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('nullstiller flyt når trekket ikke forbedrer speilet', () => {
    const result = moveFeedback(tilesFromString('ABCA'), tilesFromString('ACBA'), 4);

    expect(result.gained).toBe(0);
    expect(result.flow).toBe(0);
    expect(result.newMatchedIndexes).toEqual([]);
  });

  it.each([
    [1, 'Speilet er åpnet'],
    [2, 'Strålende speiling'],
    [3, 'Perfekt harmoni'],
  ] as const)('gir %s stjerne(r) en prestasjonstittel', (stars, title) => {
    expect(resultPresentation(stars, stars - 1)).toMatchObject({ title, isPersonalBest: true });
  });

  it('kaller ikke samme stjerneresultat en ny rekord', () => {
    expect(resultPresentation(2, 2).isPersonalBest).toBe(false);
  });

  it('oppsummerer bare kampanjebrett og samlet stjernetall', () => {
    expect(campaignSummary({ 'w1-01': 3, 'w1-02': 2, 'daily-2026-09-08': 3 }, 7)).toEqual({
      solved: 2,
      total: 90,
      stars: 5,
      blitzBest: 7,
      hasProgress: true,
    });
  });

  it('markerer bare de siste ti sekundene i Blitz som kritiske', () => {
    expect(blitzUrgency(10_001)).toBe(false);
    expect(blitzUrgency(10_000)).toBe(true);
    expect(blitzUrgency(0)).toBe(true);
  });

  it('finner neste uløste, åpne speil i en verden', () => {
    expect(activeLevelInWorld(1, {})).toBe(1);
    expect(activeLevelInWorld(1, { 'w1-01': 3, 'w1-02': 1 })).toBe(3);
    expect(activeLevelInWorld(1, Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`w1-${String(i + 1).padStart(2, '0')}`, 1])))).toBeNull();
  });
});

describe('forklaring av blindvei', () => {
  const none = { wild: 0, remove: 0 };
  it.each([
    ['tomt budsjett', 'ABAB', 0, 'Tom for trekk'],
    ['brikker som ikke går opp', 'ABCB', 2, 'Brikkene går ikke opp i par'],
    ['ett trekk igjen', 'AABB', 1, 'Ett trekk er ikke nok'],
    ['flere trekk igjen', 'AABBCC', 2, '2 trekk er ikke nok'],
    ['låst brikke, der årsaken er usikker', 'aABB', 3, 'Ingen vei videre herfra'],
  ])('%s', (_name, tiles, budgetLeft, title) => {
    expect(deadEndTitle({ tiles: tilesFromString(tiles), hand: none, budgetLeft })).toBe(title);
  });
});

it('blindvei på kvotebrett skylder ikke på antall trekk', () => {
  const [first, ...rest] = tilesFromString('AABB');
  if (first === undefined) throw new Error('Mangler brikke');
  const title = (movesLeft: number): string =>
    deadEndTitle({ tiles: [{ ...first, movesLeft }, ...rest], hand: { wild: 0, remove: 0 }, budgetLeft: 4 });
  expect(title(0)).toBe('En brikke er tom for flytt');
  expect(title(1)).toBe('Ingen vei videre herfra');
});

describe('forklaring av sterke forsøk', () => {
  it('sier kort hva som telte eller manglet', () => {
    expect(attemptFeedbackText({ strong: true, reason: 'target' })).toBe('✓ Sterkt forsøk: på mål uten angre');
    expect(attemptFeedbackText({ strong: false, reason: 'undo' })).toBe('Ikke sterkt: angre ble brukt');
    expect(attemptFeedbackText({ strong: false, reason: 'assisted' })).toContain('Speilglimt');
    for (const reason of ['nearTarget', 'slow', 'overTarget'] as const) expect(attemptFeedbackText({ strong: reason === 'nearTarget', reason })).toContain('over mål');
  });
});
