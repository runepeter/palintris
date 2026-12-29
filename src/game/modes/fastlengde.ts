import { makeRules, type OpName, type Rules } from '../../core/rules';
import { starsFor } from '../../core/scoring';
import { solve } from '../../core/solver';
import { tilesFromString, type Hand, type Tile } from '../../core/tiles';
import type { BoardMode, ModeLevel, SolvedOutcome } from './types';

type FastTool = 'mirror' | 'rotate';

interface FastLengdeLevel {
  readonly id: string;
  readonly tool: FastTool;
  /** Som tilesFromString: små bokstaver er låste brikker. */
  readonly symbols: string;
  /** Avviker fra 4 for Speil og 3 for Roter. */
  readonly length?: number;
  /** Med hånd får brettet også joker og Fjern. */
  readonly hand?: Hand;
  readonly target: number;
}

const LENGTH: Readonly<Record<FastTool, number>> = { mirror: 4, rotate: 3 };
const HAND_OPS: readonly OpName[] = ['insertWild', 'remove'];
const SLACK = 5;

/**
 * Valgt fra scripts/suggest-fixed-length.ts. Første brett per verktøy er en myk start; de andre
 * nås ikke på målet av grådig spill. Å løse parene utenfra og inn når bare målet på fast-10, og da ved flaks.
 * Ett verktøy per brett: sammen løser de alle brett med fire par på høyst tre trekk.
 * De tre siste prøver regelen sammen med lås, hånd og en annen lengde.
 */
export const FAST_LENGDE_LEVELS: readonly FastLengdeLevel[] = [
  { id: 'fast-01', tool: 'mirror', symbols: 'ABCCBDA', target: 2 },
  { id: 'fast-02', tool: 'mirror', symbols: 'CDDECEF', target: 3 },
  { id: 'fast-03', tool: 'mirror', symbols: 'BCBDDC', target: 3 },
  { id: 'fast-04', tool: 'mirror', symbols: 'DEEFAAFD', target: 4 },
  { id: 'fast-05', tool: 'mirror', symbols: 'EFABBFAE', target: 5 },
  { id: 'fast-06', tool: 'rotate', symbols: 'FABCABF', target: 2 },
  { id: 'fast-07', tool: 'rotate', symbols: 'ABBCDDAC', target: 3 },
  { id: 'fast-08', tool: 'rotate', symbols: 'BCBDEDEC', target: 3 },
  { id: 'fast-09', tool: 'rotate', symbols: 'CDCEEFDF', target: 4 },
  { id: 'fast-10', tool: 'rotate', symbols: 'DEDEFAFA', target: 5 },
  { id: 'fast-11', tool: 'mirror', symbols: 'BDADBAbB', target: 4 },
  { id: 'fast-12', tool: 'rotate', symbols: 'DDCCAACB', target: 4, length: 4, hand: { wild: 1, remove: 1 } },
  { id: 'fast-13', tool: 'mirror', symbols: 'DACABBCBD', target: 3, length: 5 },
];

const find = (levelId: string): FastLengdeLevel | undefined =>
  FAST_LENGDE_LEVELS.find((level) => level.id === (levelId || 'fast-01'));

interface Board {
  readonly tiles: readonly Tile[];
  readonly hand: Hand;
}

/** Prøvebrettene uten hånd har høyst noen tusen stillinger, så svaret kan regnes ut direkte. Ellers null. */
export const movesNeeded = (rules: Rules, board: Board): number | null => {
  const res = solve({ rules, tiles: board.tiles, hand: board.hand, maxMoves: 12, limits: { states: 5000 } });
  return res.status === 'solved' ? res.moves : null;
};

/** Introen vises på første brett for hvert verktøy. */
export const isFastLengdeStart = (levelId: string): boolean => {
  const level = find(levelId);
  return level !== undefined && FAST_LENGDE_LEVELS.find((other) => other.tool === level.tool) === level;
};

/** Lokal prototype: lagrer ingenting og er bare tilgjengelig i utviklingsserveren. */
export class FastLengdeMode implements BoardMode {
  readonly kind = 'fastlengde' as const;

  load(levelId: string): ModeLevel | null {
    const level = find(levelId);
    if (level === undefined) return null;
    return {
      id: level.id,
      world: level.tool === 'mirror' ? 3 : 2,
      n: FAST_LENGDE_LEVELS.indexOf(level) + 1,
      tiles: tilesFromString(level.symbols),
      hand: level.hand ?? { wild: 0, remove: 0 },
      rules: makeRules([level.tool, ...(level.hand === undefined ? [] : HAND_OPS)], level.length ?? LENGTH[level.tool]),
      target: level.target,
      targetExact: true,
      budget: level.target + SLACK,
      contentVersion: 1,
      showBudget: true,
    };
  }

  isUnlocked(levelId: string): boolean {
    return this.load(levelId) !== null;
  }

  onSolved(levelId: string, movesUsed: number): SolvedOutcome {
    const level = this.load(levelId);
    const next = level === null ? null : FAST_LENGDE_LEVELS[level.n]?.id ?? null;
    return {
      stars: level === null ? 0 : starsFor(movesUsed, level.target, level.budget),
      previousStars: 0,
      nextLevelId: next,
      nextUnlocked: next !== null,
      worldJustUnlocked: null,
    };
  }
}
