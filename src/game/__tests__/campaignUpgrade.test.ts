import { describe, expect, it } from 'vitest';
import { CAMPAIGN, getCampaignLevel } from '../../content/campaign';
import { legacyTarget } from '../../content/legacyTargets';
import { levelId, LEVELS_PER_WORLD, WORLD_COUNT } from '../../core/progression';
import { defaultSave, SAVE_KEY, type FirstAttempt, type SaveData } from '../../core/storage';
import { classify, masteryCount, masteryOffer, masteryProgressCount } from '../mastery';
import { CampaignMode } from '../modes/campaign';
import { SaveStore } from '../saveStore';
import { earnedSpeilglimt } from '../tools';

/** Lagring slik kampanje 1 skrev den. */
const oldAttempt = (id: string, ordinal: number, patch: Partial<FirstAttempt> = {}): FirstAttempt => ({
  levelId: id, contentVersion: 1, ordinal, activeMs: 1000, movesMade: 2, undoCount: 0,
  end: { reason: 'solved', movesUsed: legacyTarget(1, id)! }, ...patch,
});
const oldSave = (stars: Record<string, number>, attempts: readonly FirstAttempt[] = []): SaveData => ({
  ...defaultSave(),
  stars: Object.fromEntries(Object.entries(stars).map(([id, n]) => [id, { stars: n, contentVersion: 1 }])),
  campaign: { firstAttempts: Object.fromEntries(attempts.map((a) => [a.levelId, a])), access: { offeredCheckpoints: [], masteredWorlds: [] } },
});
const open = (data: SaveData): { store: SaveStore; mode: CampaignMode } => {
  let raw = JSON.stringify(data);
  const store = new SaveStore({ getItem: (key) => (key === SAVE_KEY ? raw : null), setItem: (_key, value) => { raw = value; } });
  return { store, mode: new CampaignMode(store) };
};
const solvedWorlds = (count: number): Record<string, number> => Object.fromEntries(
  Array.from({ length: count }, (_, w) => Array.from({ length: 12 }, (_, i) => [levelId(w + 1, i + 1), 2] as const)).flat());

describe('fremgang fra forrige kampanje', () => {
  it('kjenner det gamle målet på alle brett', () => {
    for (const level of CAMPAIGN.levels) expect(legacyTarget(1, level.id), level.id).toBeGreaterThanOrEqual(1);
    expect(legacyTarget(1, levelId(1, 1))).toBe(1);
    expect(legacyTarget(1, levelId(WORLD_COUNT, LEVELS_PER_WORLD))).toBe(4);
    expect(legacyTarget(99, 'w1-01')).toBeUndefined();
  });

  it('beholder stjerner, åpne verdener og Speilglimt', () => {
    const { store, mode } = open(oldSave({ ...solvedWorlds(3), 'w4-01': 3 }));
    expect(store.stars()['w4-01']).toBe(3);
    expect(mode.isUnlocked('w4-02')).toBe(true);
    expect(mode.isUnlocked('w5-01')).toBe(false);
    expect(earnedSpeilglimt(store.data)).toBe(12);
  });

  it('senker ikke stjernene når et nytt brett går dårligere', () => {
    const { store, mode } = open(oldSave({ 'w1-01': 3, 'w1-02': 3 }));
    mode.beginAttempt('w1-02');
    mode.onSolved('w1-02', getCampaignLevel('w1-02')!.budget);
    expect(store.stars()['w1-02']).toBe(3);
  });

  it('teller sterke forsøk mot det gamle målet, også når det nye er et annet', () => {
    const changed = CAMPAIGN.levels.filter((l) => legacyTarget(1, l.id)! > l.target);
    expect(changed.length).toBeGreaterThan(0);
    for (const level of changed) expect(classify(oldAttempt(level.id, 1), level), level.id).toBe('strong');
    const harder = CAMPAIGN.levels.find((l) => l.target > legacyTarget(1, l.id)! + 1)!;
    expect(classify(oldAttempt(harder.id, 1, { end: { reason: 'solved', movesUsed: harder.target } }), harder)).toBe('ordinary');
  });

  it('lar gamle og nye sterke forsøk åpne mestringsprøven sammen', () => {
    const { store, mode } = open(oldSave({ 'w1-01': 3, 'w1-02': 3 }, [oldAttempt('w1-01', 1), oldAttempt('w1-02', 2)]));
    expect(masteryCount(store.data, 1)).toBe(2);
    expect(masteryProgressCount(store.data, 1)).toBe(2);
    expect(masteryOffer(store.data, 1)).toBeNull();
    const target = getCampaignLevel('w1-03')!.target;
    mode.beginAttempt('w1-03');
    for (let i = 1; i < target; i++) mode.recordCommand('w1-03', { type: 'swap', a: 0, b: 1 }, { movesUsed: i, budgetLeft: 5, solved: false });
    mode.recordCommand('w1-03', { type: 'swap', a: 0, b: 1 }, { movesUsed: target, budgetLeft: 4, solved: true });
    mode.onSolved('w1-03', target);
    expect(store.data.campaign?.access.offeredCheckpoints).toEqual(['w1-15']);
  });

  it.each([
    ['påbegynt', { end: undefined, movesMade: 1 }],
    ['urørt', { end: undefined, movesMade: 0 }],
    ['nullstilt', { end: { reason: 'reset' as const, movesUsed: 1 } }],
  ])('gir et eget førsteforsøk på det nye brettet når det gamle var %s', (_name, patch) => {
    const { store, mode } = open(oldSave({ 'w1-01': 3 }, [oldAttempt('w1-01', 1), oldAttempt('w1-02', 2, patch)]));
    mode.beginAttempt('w1-02');
    expect(store.data.campaign?.firstAttempts['w1-02']).toEqual({ levelId: 'w1-02', contentVersion: CAMPAIGN.contentVersion,
      ordinal: 3, activeMs: 0, movesMade: 0, undoCount: 0 });
  });

  it('gir ikke nytt førsteforsøk på et nivå som alt er løst', () => {
    const before = oldAttempt('w1-01', 1);
    const { store, mode } = open(oldSave({ 'w1-01': 3 }, [before]));
    mode.beginAttempt('w1-01');
    expect(store.data.campaign?.firstAttempts['w1-01']).toEqual(before);
  });
});
