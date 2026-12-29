import { CAMPAIGN, getCampaignLevel } from '../content/campaign';
import { legacyTarget } from '../content/legacyTargets';
import type { Level } from '../core/level';
import { introductionsSolved, isWorldMastered, isWorldUnlocked, levelId, parseLevelId } from '../core/progression';
import { campaignProgress, starMap, type FirstAttempt, type SaveData } from '../core/storage';

export type Family = 'adjacent' | 'rotation' | 'mirror' | 'locked' | 'hand' | 'combination';
const FAMILIES: readonly Family[] = ['adjacent', 'rotation', 'mirror', 'locked', 'hand', 'combination'];

export const familyFor = (id: string): Family | null => {
  const parsed = parseLevelId(id);
  return parsed === null || parsed.n === 15 ? null : FAMILIES[parsed.world - 1] ?? null;
};

export const classify = (attempt: FirstAttempt, level: Level): 'strong' | 'ordinary' | 'struggling' => {
  // Et førsteforsøk fra en tidligere kampanje teller fortsatt, målt mot brettet det ble spilt på.
  const current = attempt.contentVersion === level.contentVersion;
  const target = current ? level.target : legacyTarget(attempt.contentVersion, attempt.levelId);
  if (attempt.assisted === true || target === undefined) return 'ordinary';
  const end = attempt.end;
  if (end === undefined) return 'ordinary';
  if ((end.reason === 'reset' || end.reason === 'exhausted') && attempt.movesMade > 0) return 'struggling';
  if (end.reason !== 'solved' || (current && !level.targetExact) || attempt.undoCount > 0) return 'ordinary';
  return end.movesUsed <= target ||
    (end.movesUsed === target + 1 && attempt.activeMs <= 15000 * Math.max(1, target)) ? 'strong' : 'ordinary';
};

/** Forsøket gjelder et brett som siden er byttet ut, og spilleren har ikke løst nivået. Da får det nye brettet et eget førsteforsøk. */
export const isReplacedAttempt = (attempt: FirstAttempt, level: Level, stars: number): boolean =>
  stars <= 0 && attempt.contentVersion < level.contentVersion;

export type AttemptReason = 'target' | 'nearTarget' | 'slow' | 'overTarget' | 'undo' | 'assisted';
export interface AttemptFeedback { readonly strong: boolean; readonly reason: AttemptReason }

/** Hvorfor et løst førsteforsøk ble (ikke) sterkt, med samme regler som classify. Null når regelen ikke gjelder. */
export const attemptFeedback = (attempt: FirstAttempt, level: Level): AttemptFeedback | null => {
  const end = attempt.end;
  if (end?.reason !== 'solved' || attempt.contentVersion !== level.contentVersion || !level.targetExact) return null;
  if (attempt.assisted === true) return { strong: false, reason: 'assisted' };
  if (attempt.undoCount > 0) return { strong: false, reason: 'undo' };
  if (end.movesUsed <= level.target) return { strong: true, reason: 'target' };
  if (end.movesUsed > level.target + 1) return { strong: false, reason: 'overTarget' };
  return attempt.activeMs <= 15000 * Math.max(1, level.target) ? { strong: true, reason: 'nearTarget' } : { strong: false, reason: 'slow' };
};

export const recentFirstAttempts = (data: SaveData, family: Family): readonly FirstAttempt[] =>
  Object.values(campaignProgress(data).firstAttempts)
    .filter((a) => a.end !== undefined && familyFor(a.levelId) === family)
    .sort((a, b) => b.ordinal - a.ordinal).slice(0, 5);

export const masteryCount = (data: SaveData, world: number, kind: 'strong' | 'struggling' = 'strong'): number => {
  const family = FAMILIES[world - 1];
  if (family === undefined) return 0;
  return recentFirstAttempts(data, family).filter((a) => {
    const level = getCampaignLevel(a.levelId);
    return level !== undefined && classify(a, level) === kind;
  }).length;
};

/** Optimistisk visningsgrense etter et resultat; endrer ikke tilbud eller opptjening. */
export const masteryProgressCount = (data: SaveData, world: number): number | null => {
  const family = FAMILIES[world - 1];
  if (family === undefined) return null;
  const attempts = campaignProgress(data).firstAttempts;
  const replaced = (a: FirstAttempt): boolean => {
    const level = getCampaignLevel(a.levelId);
    return level !== undefined && isReplacedAttempt(a, level, data.stars[a.levelId]?.stars ?? 0);
  };
  const completed = Object.values(attempts).filter((a) => a.end !== undefined && familyFor(a.levelId) === family && !replaced(a));
  const possible = completed.map((a) => {
    const level = getCampaignLevel(a.levelId);
    return { ordinal: a.ordinal, strong: level !== undefined && classify(a, level) === 'strong' };
  });
  let ordinal = Object.values(attempts).reduce((max, a) => Math.max(max, a.ordinal), 0);
  for (const level of CAMPAIGN.levels) {
    if (familyFor(level.id) !== family || !level.targetExact || (data.stars[level.id]?.stars ?? 0) > 0) continue;
    const attempt = attempts[level.id];
    if (attempt === undefined || replaced(attempt)) {
      possible.push({ ordinal: ++ordinal, strong: true });
    } else if (attempt.assisted !== true && attempt.end === undefined && attempt.movesMade === 0 && attempt.undoCount === 0 && attempt.contentVersion === level.contentVersion) {
      // Ny inngang avslutter delvis spilte forsøk; nulltrekksforsøk beholder derimot ordinalen.
      possible.push({ ordinal: attempt.ordinal, strong: true });
    }
  }
  const attainable = possible.sort((a, b) => b.ordinal - a.ordinal).slice(0, 5).filter((a) => a.strong).length;
  return attainable >= 3 ? masteryCount(data, world) : null;
};

export const masteryOffer = (data: SaveData, world: number): string | null => {
  const stars = starMap(data);
  const access = campaignProgress(data).access;
  if (!isWorldUnlocked(world, stars, access) || !introductionsSolved(world, stars) || isWorldMastered(world, stars, access)) return null;
  const checkpoint = levelId(world, 15);
  return access.offeredCheckpoints.includes(checkpoint) || masteryCount(data, world) >= 3 ? checkpoint : null;
};

/** Først når ett sterkt førsteforsøk gjenstår, betyr begrepet noe for spilleren. */
export const oneStrongFromOffer = (data: SaveData, world: number): boolean =>
  introductionsSolved(world, starMap(data)) && !campaignProgress(data).access.masteredWorlds.includes(world) && masteryProgressCount(data, world) === 2;

export const practiceDestination = (data: SaveData, world: number): string | null => {
  if (masteryCount(data, world, 'struggling') < 3) return null;
  const family = FAMILIES[world - 1];
  return CAMPAIGN.levels.filter((l) => familyFor(l.id) === family && (data.stars[l.id]?.stars ?? 0) > 0)
    .sort((a, b) => a.target - b.target || a.tiles.length - b.tiles.length || a.id.localeCompare(b.id))[0]?.id ?? null;
};

export class ActivePlayClock {
  private eligible = false;

  tick(delta: number, eligible: boolean): number {
    const elapsed = eligible && this.eligible && Number.isFinite(delta) && delta > 0 ? delta : 0;
    this.eligible = eligible;
    return elapsed;
  }

  suspend(): void { this.eligible = false; }
}
