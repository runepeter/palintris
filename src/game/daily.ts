import { DAILY_CYCLE, DAILY_PUZZLES, DAILY_VERSION, type DailyPuzzle } from '../content/daily';
import type { DailyAttempt, DailyProgress, SaveData } from '../core/storage';

/** Dagens brett har ingen reell trekkgrense; budsjettet er bare stjernegrunnlag. */
export const DAILY_BUDGET = 999;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const PUZZLE_ID = /^daily-(\d{4}-\d{2}-\d{2})-v(\d+)$/;
const DAY_MS = 86_400_000;
/** En mandag, så brettlistens ukerytme følger kalenderuken. */
const CYCLE_START = Date.UTC(2026, 11, 28);

export const utcDateKey = (d: Date): string => d.toISOString().slice(0, 10);

export const dailyPuzzleId = (dateKey: string, contentVersion: number): string =>
  `daily-${dateKey}-v${contentVersion}`;

const dateFromKey = (dateKey: string): Date | null => {
  if (!DATE_KEY.test(dateKey)) return null;
  const d = new Date(`${dateKey}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Fanger overflyt som '2026-02-30', der Date ruller videre til neste måned.
  return utcDateKey(d) === dateKey ? d : null;
};

const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'] as const;

/** «26. september» for visning; tom streng for ugyldig nøkkel. */
export const formatDailyDate = (dateKey: string): string => {
  const d = dateFromKey(dateKey);
  return d === null ? '' : `${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()] ?? ''}`;
};

export const parseDailyPuzzleId = (id: string): { dateKey: string; contentVersion: number } | null => {
  const m = PUZZLE_ID.exec(id);
  if (m === null) return null;
  const dateKey = m[1];
  const version = m[2];
  if (dateKey === undefined || version === undefined) return null;
  if (dateFromKey(dateKey) === null) return null;
  return { dateKey, contentVersion: Number(version) };
};

const shiftDays = (dateKey: string, days: number): string | null => {
  const d = dateFromKey(dateKey);
  return d === null ? null : utcDateKey(new Date(d.getTime() + days * DAY_MS));
};

/**
 * Dagens brett er likt på alle enheter: datoen peker rett inn i den ferdigbygde listen.
 * Null for ugyldig dato og for versjoner denne utgaven ikke kjenner.
 */
export const dailyPuzzle = (dateKey: string, contentVersion: number): DailyPuzzle | null => {
  const d = dateFromKey(dateKey);
  if (d === null || contentVersion !== DAILY_VERSION) return null;
  const day = Math.round((d.getTime() - CYCLE_START) / DAY_MS);
  return DAILY_PUZZLES[((day % DAILY_CYCLE) + DAILY_CYCLE) % DAILY_CYCLE] ?? null;
};

export const mmss = (timeMs: number): string => {
  const total = Math.max(0, Math.floor(timeMs / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Antall sammenhengende dager til og med `dateKey` med minst ett fullført forsøk påbegynt samme dag. */
export const streakAfter = (attempts: readonly DailyAttempt[], dateKey: string): number => {
  const done = new Set<string>();
  for (const a of attempts) {
    if (a.late === true) continue;
    const parsed = parseDailyPuzzleId(a.puzzleId);
    if (parsed !== null) done.add(parsed.dateKey);
  }
  let count = 0;
  let cursor: string | null = dateKey;
  while (cursor !== null && done.has(cursor)) {
    count++;
    cursor = shiftDays(cursor, -1);
  }
  return count;
};

/**
 * Rekka slik den skal stå på skjermen. Den lagrede `streak` oppdateres først når
 * dagen fullføres, så et åpent brett viser rekka til og med i går. Uten dette sto
 * gårsdagens tall igjen selv når kjeden var brutt, og hoppet så ned ved løsning.
 */
export const displayStreak = (save: SaveData, todayKey: string): number => {
  const attempts = save.daily.attempts;
  const solvedToday = attempts.some((a) => parseDailyPuzzleId(a.puzzleId)?.dateKey === todayKey);
  if (solvedToday) return save.daily.streak;
  const yesterday = shiftDays(todayKey, -1);
  return yesterday === null ? 0 : streakAfter(attempts, yesterday);
};

/** Færrest trekk vinner, deretter minst tid. */
export const bestAttempt = (
  attempts: readonly DailyAttempt[],
  puzzleId: string
): DailyAttempt | undefined => {
  let best: DailyAttempt | undefined;
  for (const a of attempts) {
    if (a.puzzleId !== puzzleId) continue;
    if (best === undefined || a.moves < best.moves || (a.moves === best.moves && a.timeMs < best.timeMs)) {
      best = a;
    }
  }
  return best;
};

/** Påbegynt en annen dag enn brettets egen, altså en utfordring fra en tidligere dag. */
export const startedLate = (progress: DailyProgress): boolean =>
  parseDailyPuzzleId(progress.puzzleId)?.dateKey !== progress.startedAt.slice(0, 10);

/**
 * Gjør `puzzleId` til brettet som spilles. Et halvspilt dagsbrett og en halvspilt utfordring
 * legger hverandre på vent; gårsdagens uferdige brett og brett fra gamle lister forkastes.
 */
export const openDailyPuzzle = (data: SaveData, puzzleId: string, todayId: string): SaveData => {
  const { inProgress, paused, ...daily } = data.daily;
  const slots = [inProgress, paused].filter((p) => p !== undefined);
  const current = slots.find((p) => p.puzzleId === puzzleId);
  const other = slots.find((p) => {
    const parsed = parseDailyPuzzleId(p.puzzleId);
    return p.puzzleId !== puzzleId && parsed !== null && dailyPuzzle(parsed.dateKey, parsed.contentVersion) !== null &&
      (p.puzzleId === todayId || startedLate(p));
  });
  return { ...data, daily: { ...daily,
    ...(current === undefined ? {} : { inProgress: current }),
    ...(other === undefined ? {} : { paused: other }) } };
};
