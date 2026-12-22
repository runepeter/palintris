import type { MoveCommand } from '../../core/commands';
import { makeRules, type Rules } from '../../core/rules';
import { starsFor } from '../../core/scoring';
import { solve } from '../../core/solver';
import { applyMove } from '../../core/step';
import { makeSnapshot, makeTile, type Hand, type Tile } from '../../core/tiles';
import type { IntroSpec } from '../intro';
import type { BoardMode, ModeLevel, SolvedOutcome } from './types';

type FastTool = 'mirror' | 'rotate';

interface FastLengdeLevel {
  readonly id: string;
  readonly tool: FastTool;
  readonly symbols: string;
  readonly target: number;
}

const LENGTH: Readonly<Record<FastTool, number>> = { mirror: 4, rotate: 3 };
const SLACK = 5;

/**
 * Valgt fra scripts/suggest-fixed-length.ts. Første brett per verktøy er en myk start; de andre
 * nås ikke på målet av grådig spill. Å løse parene utenfra og inn når bare målet på fast-10, og da ved flaks.
 * Ett verktøy per brett: sammen løser de alle brett med fire par på høyst tre trekk.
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
];

const find = (levelId: string): FastLengdeLevel | undefined =>
  FAST_LENGDE_LEVELS.find((level) => level.id === (levelId || 'fast-01'));

export const fastLengdeTool = (level: Pick<ModeLevel, 'rules'>): string =>
  `${level.rules.allowedOps.has('mirror') ? 'Speil' : 'Roter'} nøyaktig ${level.rules.segmentLength ?? 0}`;

interface Board {
  readonly tiles: readonly Tile[];
  readonly hand: Hand;
}

/** Sant når trekket er lovlig, men lar symbolene stå i samme rekkefølge. */
export const changesNothing = (rules: Rules, board: Board, move: MoveCommand): boolean => {
  const next = applyMove(rules, makeSnapshot(board.tiles, board.hand), move);
  return next.ok && next.value.tiles.every((tile, i) => tile.symbol === board.tiles[i]?.symbol);
};

/** Prøvebrettene har høyst 2520 stillinger, så svaret kan regnes ut direkte. */
export const movesNeeded = (rules: Rules, board: Board): number | null => {
  const res = solve({ rules, tiles: board.tiles, hand: board.hand, maxMoves: 12, limits: { states: 5000 } });
  return res.status === 'solved' ? res.moves : null;
};

/** Vises på første brett for hvert verktøy, og bak «?» på alle. */
export const fastLengdeIntro = (levelId: string): IntroSpec | null => {
  const level = find(levelId);
  if (level === undefined) return null;
  const mirror = level.tool === 'mirror';
  return {
    id: level.id,
    mechanic: level.tool,
    title: mirror ? 'Speil nøyaktig fire' : 'Roter nøyaktig tre',
    text: `Like brikker skal stå rett overfor hverandre.\nTrykk på brettet og dra rammen. Velg ${mirror ? '⇋' : '⟲ eller ⟳'}.`,
    compactText: `Like brikker overfor hverandre. Dra, velg ${mirror ? '⇋' : '⟲ eller ⟳'}.`,
    gesture: 'drag',
  };
};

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
      tiles: [...level.symbols].map((symbol, id) => makeTile(id, symbol)),
      hand: { wild: 0, remove: 0 },
      rules: makeRules([level.tool], LENGTH[level.tool]),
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
