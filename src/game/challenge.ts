import type { Command } from '../core/commands';
import type { DailyAttempt } from '../core/storage';
import { dailyPuzzle, formatDailyDate, parseDailyPuzzleId, utcDateKey } from './daily';
import { ruleName } from './fixedRule';

/** Beste resultat på ett brett, og hvilket forsøk det kom på. */
export interface ChallengeScore {
  readonly moves: number;
  readonly tries: number;
}

/** Et dagsbrett med resultatet til den som sendte lenken. */
export interface Challenge {
  readonly puzzleId: string;
  readonly score: ChallengeScore;
}

export type ChallengeOutcome = 'won' | 'tied' | 'behind' | 'lost';

export const CHALLENGE_PARAM = 'utfordring';
const LINK = /^(\d{4}-\d{2}-\d{2})\.(\d{1,3})\.(\d{1,2})\.(\d{1,2})$/;
const MAX_SHARED = 99;

/**
 * Hvor mange ganger spilleren har begynt på nytt. Nullstill og Angre helt tilbake teller likt;
 * ett enkelt angret trekk er en rettelse, ikke et nytt forsøk.
 */
export const restartsIn = (commands: readonly Command[]): number => {
  const history: number[] = [];
  let depth = 0;
  let deepest = 0;
  let restarts = 0;
  for (const { type } of commands) {
    if (type === 'undo') depth = history.pop() ?? 0;
    else {
      history.push(depth);
      depth = type === 'reset' ? 0 : depth + 1;
    }
    deepest = Math.max(deepest, depth);
    if (depth === 0) {
      if (deepest >= 2) restarts++;
      deepest = 0;
    }
  }
  return restarts;
};

/** Forsøk brukt på brettet til nå, medregnet dem spilleren avbrøt med Nullstill eller Angre. */
export const triesUsed = (attempts: readonly DailyAttempt[], puzzleId: string): number =>
  attempts.reduce((sum, a) => a.puzzleId === puzzleId ? sum + 1 + (a.restarts ?? 0) : sum, 0);

/** Færrest trekk teller først, og forsøkene telles til spilleren kom dit. Trening etterpå endrer ingenting. */
export const challengeScore = (attempts: readonly DailyAttempt[], puzzleId: string): ChallengeScore | null => {
  let best: ChallengeScore | null = null;
  let tries = 0;
  for (const a of attempts) {
    if (a.puzzleId !== puzzleId) continue;
    tries += 1 + (a.restarts ?? 0);
    if (best === null || a.moves < best.moves) best = { moves: a.moves, tries };
  }
  return best;
};

/** `behind` betyr at spilleren fortsatt kan finne en kortere løsning; `lost` er endelig. */
export const challengeOutcome = (mine: ChallengeScore, theirs: ChallengeScore, target: number): ChallengeOutcome => {
  const diff = mine.moves - theirs.moves || mine.tries - theirs.tries;
  if (diff < 0) return 'won';
  if (diff === 0) return 'tied';
  return mine.moves > target ? 'behind' : 'lost';
};

const OUTCOME_TITLES: Readonly<Record<ChallengeOutcome, string>> = {
  won: 'Du vant!',
  tied: 'Uavgjort',
  behind: 'Vennen leder',
  lost: 'Vennen vant',
};

export const challengeTitle = (outcome: ChallengeOutcome): string => OUTCOME_TITLES[outcome];

export const scoreText = ({ moves, tries }: ChallengeScore): string => `${moves} trekk på forsøk ${tries}`;

/** Lenken bærer brettet og resultatet, aldri trekkene. */
export const challengeUrl = ({ puzzleId, score }: Challenge, base: string): string | null => {
  const parsed = parseDailyPuzzleId(puzzleId);
  if (parsed === null) return null;
  const url = new URL('/', base);
  const { dateKey, contentVersion } = parsed;
  url.searchParams.set(CHALLENGE_PARAM, [dateKey, contentVersion, Math.min(MAX_SHARED, score.moves), Math.min(MAX_SHARED, score.tries)].join('.'));
  return url.href;
};

/** Null uten utfordring i adressen, `invalid` når lenken er ødelagt, fra framtiden eller fra en gammel brettliste. */
export const readChallenge = (search: string, now: Date): Challenge | 'invalid' | null => {
  const raw = new URLSearchParams(search).get(CHALLENGE_PARAM);
  if (raw === null) return null;
  const m = LINK.exec(raw);
  if (m === null) return 'invalid';
  const [, dateKey = '', version, movesRaw, triesRaw] = m;
  const puzzle = dailyPuzzle(dateKey, Number(version));
  const moves = Number(movesRaw);
  const tries = Number(triesRaw);
  if (puzzle === null || dateKey > utcDateKey(now) || moves < puzzle.target || tries < 1) return 'invalid';
  return { puzzleId: `daily-${dateKey}-v${Number(version)}`, score: { moves, tries } };
};

/** Meldingen til vennen. Et svar går tilbake til den som utfordret, og spør derfor ikke igjen. */
export const challengeText = (challenge: Challenge, base: string, isReply: boolean): string | null => {
  const parsed = parseDailyPuzzleId(challenge.puzzleId);
  const puzzle = parsed === null ? null : dailyPuzzle(parsed.dateKey, parsed.contentVersion);
  const url = challengeUrl(challenge, base);
  if (parsed === null || puzzle === null || url === null) return null;
  const { moves } = challenge.score;
  return [
    `Palintris Daglig · ${formatDailyDate(parsed.dateKey)} · ${ruleName(puzzle.rule)}`,
    `${scoreText(challenge.score)} · mål ${puzzle.target}`,
    '🟩'.repeat(Math.min(moves, puzzle.target)) + '🟨'.repeat(Math.max(0, moves - puzzle.target)),
    isReply ? 'Her er svaret mitt på utfordringen.' : 'Klarer du det bedre?',
    url,
  ].join('\n');
};
