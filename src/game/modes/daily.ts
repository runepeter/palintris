import { makeRules } from '../../core/rules';
import { starsFor } from '../../core/scoring';
import type { DailyAttempt } from '../../core/storage';
import { setDailyProgress } from '../../core/storage';
import { makeTile } from '../../core/tiles';
import { bestAttempt, DAILY_BUDGET, dailyPuzzle, dailyPuzzleId, parseDailyPuzzleId, startedLate, streakAfter, utcDateKey } from '../daily';
import { restartsIn } from '../challenge';
import type { SaveStore } from '../saveStore';
import type { BoardMode, ModeLevel, SolvedInfo, SolvedOutcome } from './types';

const NOTHING: SolvedOutcome = {
  stars: 0,
  previousStars: 0,
  nextLevelId: null,
  nextUnlocked: false,
  worldJustUnlocked: null,
};

/** Dagens brett hører ikke til noen verden; brettet bruker feltene bare til visning. */
const NO_WORLD = 0;

export class DailyMode implements BoardMode {
  readonly kind = 'daily' as const;

  constructor(
    private readonly store: SaveStore,
    private readonly contentVersion: number,
    private readonly now: () => Date
  ) {}

  todayId(): string {
    return dailyPuzzleId(utcDateKey(this.now()), this.contentVersion);
  }

  load(levelId: string): ModeLevel | null {
    const parsed = parseDailyPuzzleId(levelId);
    if (parsed === null) return null;
    const puzzle = dailyPuzzle(parsed.dateKey, parsed.contentVersion);
    if (puzzle === null) return null;
    return {
      id: levelId,
      world: NO_WORLD,
      n: NO_WORLD,
      tiles: [...puzzle.symbols].map((symbol, i) => makeTile(i, symbol)),
      hand: { wild: 0, remove: 0 },
      rules: makeRules([puzzle.rule.tool], puzzle.rule.length),
      target: puzzle.target,
      targetExact: true,
      budget: DAILY_BUDGET,
      contentVersion: parsed.contentVersion,
      showBudget: false,
    };
  }

  /** Dagens brett er alltid åpent; det er ingen progresjon å låse opp. */
  isUnlocked(): boolean {
    return true;
  }

  onSolved(levelId: string, movesUsed: number, info?: SolvedInfo): SolvedOutcome {
    const parsed = parseDailyPuzzleId(levelId);
    if (parsed === null) return NOTHING;
    const puzzle = dailyPuzzle(parsed.dateKey, parsed.contentVersion);
    if (puzzle === null) return NOTHING;

    const attempts = this.store.data.daily.attempts;
    const earlier = attempts.filter((a) => a.puzzleId === levelId);
    const best = bestAttempt(attempts, levelId);
    const previousStars = best === undefined ? 0 : starsFor(best.moves, puzzle.target, DAILY_BUDGET);
    const stars = starsFor(movesUsed, puzzle.target, DAILY_BUDGET);

    const progress = this.store.data.daily.inProgress;
    const played = progress?.puzzleId === levelId ? progress : undefined;
    const restarts = restartsIn(played?.commands ?? []);
    const today = utcDateKey(this.now());
    const late = played === undefined ? parsed.dateKey !== today : startedLate(played);

    const record: DailyAttempt = {
      puzzleId: levelId,
      attempt: earlier.length + 1,
      moves: movesUsed,
      timeMs: info?.timeMs ?? 0,
      target: puzzle.target,
      completedAt: this.now().toISOString(),
      ...(restarts > 0 ? { restarts } : {}),
      ...(late ? { late: true as const } : {}),
    };

    this.store.update((d) => {
      const next = [...d.daily.attempts, record];
      // Streaken endrer seg bare av dagens første fullførte forsøk, aldri av et gammelt brett.
      const todayDone = next.some((a) => a.late !== true && parseDailyPuzzleId(a.puzzleId)?.dateKey === today);
      const streak = earlier.length === 0 && !late ? streakAfter(next, todayDone ? today : parsed.dateKey) : d.daily.streak;
      return setDailyProgress({ ...d, daily: { ...d.daily, attempts: next, streak } }, undefined);
    });

    return { stars, previousStars, nextLevelId: null, nextUnlocked: false, worldJustUnlocked: null };
  }
}
