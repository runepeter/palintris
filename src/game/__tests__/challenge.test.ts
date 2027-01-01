import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DAILY_VERSION } from '../../content/daily';
import type { Command } from '../../core/commands';
import { defaultSave, parseSave, type DailyAttempt, type DailyProgress, type SaveData, type StorageLike } from '../../core/storage';
import { challengeOutcome, challengeScore, challengeText, challengeUrl, readChallenge, restartsIn, triesUsed } from '../challenge';
import { dailyPuzzle, dailyPuzzleId, displayStreak, openDailyPuzzle, utcDateKey } from '../daily';
import { DailyMode } from '../modes/daily';
import { SaveStore } from '../saveStore';

const NOW = new Date('2027-01-05T12:00:00.000Z');
const TODAY = dailyPuzzleId('2027-01-05', DAILY_VERSION);
/** Fredag: Roter 5, mål 4. */
const OLD = dailyPuzzleId('2027-01-01', DAILY_VERSION);
const BASE = 'https://palintris.vercel.app/?noe=annet#x';

const move: Command = { type: 'rotate', from: 0, to: 4, dir: 'left' };
const undo: Command = { type: 'undo' };
const reset: Command = { type: 'reset' };

const attempt = (moves: number, over: Partial<DailyAttempt> = {}): DailyAttempt =>
  ({ puzzleId: OLD, attempt: 1, moves, timeMs: 1000, target: 4, completedAt: '2027-01-05T10:00:00.000Z', ...over });

const progress = (puzzleId: string, startedAt: string, commands: readonly Command[] = [move]): DailyProgress =>
  ({ puzzleId, startedAt, elapsedMs: 1, commands });

const mem = (): StorageLike => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

describe('restartsIn', () => {
  it('teller Nullstill etter minst to trekk', () => {
    expect(restartsIn([move, move, reset, move, move, move, reset, move])).toBe(2);
  });

  it('teller Angre helt tilbake som Nullstill, og gjentatt Nullstill bare én gang', () => {
    expect(restartsIn([move, move, undo, undo, move])).toBe(1);
    expect(restartsIn([move, move, reset, reset])).toBe(1);
  });

  it('teller ikke ett rettet trekk eller angring underveis', () => {
    expect(restartsIn([move, undo, move, reset, move, move, undo, move])).toBe(0);
  });

  it('følger dybden også når Nullstill angres', () => {
    // Nullstill angret: tilbake på dybde 2, så ett steg til start er en ny omstart.
    expect(restartsIn([move, move, reset, undo, undo, undo])).toBe(2);
  });
});

describe('challengeScore', () => {
  it('teller forsøkene fram til beste løsning, også de avbrutte', () => {
    const attempts = [attempt(6, { restarts: 2 }), attempt(4, { attempt: 2, restarts: 1 }), attempt(4, { attempt: 3 }), attempt(7, { attempt: 4 })];
    expect(challengeScore(attempts, OLD)).toEqual({ moves: 4, tries: 5 });
    expect(triesUsed(attempts, OLD)).toBe(7);
  });

  it('gir null når brettet ikke er løst', () => {
    expect(challengeScore([attempt(4)], TODAY)).toBeNull();
  });
});

describe('challengeOutcome', () => {
  it('lar trekk gå foran forsøk, og er først endelig når målet er nådd', () => {
    expect(challengeOutcome({ moves: 4, tries: 9 }, { moves: 5, tries: 1 }, 4)).toBe('won');
    expect(challengeOutcome({ moves: 4, tries: 2 }, { moves: 4, tries: 3 }, 4)).toBe('won');
    expect(challengeOutcome({ moves: 4, tries: 3 }, { moves: 4, tries: 3 }, 4)).toBe('tied');
    expect(challengeOutcome({ moves: 5, tries: 1 }, { moves: 4, tries: 3 }, 4)).toBe('behind');
    expect(challengeOutcome({ moves: 4, tries: 4 }, { moves: 4, tries: 3 }, 4)).toBe('lost');
  });
});

describe('lenken', () => {
  it('kommer tilbake til samme brett og resultat for alle dager', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 3000 }), fc.integer({ min: 0, max: 90 }), fc.integer({ min: 1, max: 99 }), (daysAgo, extra, tries) => {
      const puzzleId = dailyPuzzleId(utcDateKey(new Date(NOW.getTime() - daysAgo * 86_400_000)), DAILY_VERSION);
      const challenge = { puzzleId, score: { moves: 5 + extra, tries } };
      expect(readChallenge(new URL(challengeUrl(challenge, BASE) ?? '').search, NOW)).toEqual(challenge);
    }));
  });

  it('er kort og peker på forsiden', () => {
    expect(challengeUrl({ puzzleId: OLD, score: { moves: 4, tries: 3 } }, BASE)).toBe('https://palintris.vercel.app/?utfordring=2027-01-01.2.4.3');
  });

  it('avviser framtid, gammel brettliste, umulige resultater og søppel', () => {
    for (const raw of ['2027-01-06.2.5.1', '2027-01-01.1.4.1', '2027-01-01.2.3.1', '2027-01-01.2.4.0', '2027-02-30.2.5.1', '2027-01-01.2.4.1x', ''])
      expect(readChallenge(`?utfordring=${raw}`, NOW), raw).toBe('invalid');
    expect(readChallenge('?mode=daily', NOW)).toBeNull();
  });
});

describe('challengeText', () => {
  it('viser resultatet uten trekkene, og slutter med lenken', () => {
    expect(challengeText({ puzzleId: OLD, score: { moves: 5, tries: 3 } }, BASE, false)).toBe([
      'Palintris Daglig · 1. januar · Roter 5', '5 trekk på forsøk 3 · mål 4', '🟩🟩🟩🟩🟨', 'Klarer du det bedre?',
      'https://palintris.vercel.app/?utfordring=2027-01-01.2.5.3'].join('\n'));
  });
});

describe('gammelt brett i DailyMode', () => {
  it('lagrer omstarter, men rører ikke rekka', () => {
    const store = new SaveStore(mem());
    const mode = new DailyMode(store, DAILY_VERSION, () => NOW);
    mode.onSolved(TODAY, 3);
    store.update((d) => ({ ...d, daily: { ...d.daily, inProgress: progress(OLD, '2027-01-05T11:00:00.000Z', [move, move, reset, move]) } }));
    mode.onSolved(OLD, 4);
    const saved = parseSave(JSON.parse(JSON.stringify(store.data)));
    expect(saved?.daily.attempts.at(-1)).toMatchObject({ puzzleId: OLD, restarts: 1, late: true });
    expect(saved?.daily.streak).toBe(1);
  });

  it('tetter ikke et hull i rekka, heller ikke når dagens løses etterpå', () => {
    const store = new SaveStore(mem());
    const mode = new DailyMode(store, DAILY_VERSION, () => NOW);
    mode.onSolved(dailyPuzzleId('2027-01-04', DAILY_VERSION), 5);
    expect(displayStreak(store.data, '2027-01-05')).toBe(0);
    mode.onSolved(TODAY, 5);
    expect(store.data.daily.streak).toBe(1);
  });

  it('teller dagens brett som ble påbegynt før midnatt', () => {
    const store = new SaveStore(mem());
    const mode = new DailyMode(store, DAILY_VERSION, () => new Date('2027-01-06T00:01:00.000Z'));
    store.update((d) => ({ ...d, daily: { ...d.daily, inProgress: progress(TODAY, '2027-01-05T23:58:00.000Z') } }));
    mode.onSolved(TODAY, 5);
    expect(store.data.daily.streak).toBe(1);
    expect(store.data.daily.attempts[0]).not.toHaveProperty('late');
  });
});

describe('openDailyPuzzle', () => {
  const save = (inProgress: DailyProgress, paused?: DailyProgress): SaveData =>
    ({ ...defaultSave(), daily: { attempts: [], streak: 0, inProgress, ...(paused === undefined ? {} : { paused }) } });
  const today = progress(TODAY, '2027-01-05T09:00:00.000Z');
  const old = progress(OLD, '2027-01-05T10:00:00.000Z');

  it('legger dagens på vent mens utfordringen spilles, og henter den igjen', () => {
    const challenged = openDailyPuzzle(save(today), OLD, TODAY);
    expect(challenged.daily).toEqual({ attempts: [], streak: 0, paused: today });
    expect(openDailyPuzzle(save(old, today), TODAY, TODAY).daily).toEqual({ attempts: [], streak: 0, inProgress: today, paused: old });
  });

  it('overlever lagring, og en ødelagt verdi koster bare det brettet', () => {
    const data = save(old, today);
    expect(parseSave(JSON.parse(JSON.stringify(data)))?.daily).toEqual(data.daily);
    expect(parseSave({ ...data, daily: { ...data.daily, paused: 7 } })?.daily).toEqual(save(old).daily);
  });

  it('forkaster gårsdagens uferdige brett og brett fra en gammel liste', () => {
    for (const stale of [progress(dailyPuzzleId('2027-01-04', DAILY_VERSION), '2027-01-04T10:00:00.000Z'), progress('daily-2027-01-05-v1', '2027-01-05T10:00:00.000Z')])
      expect(openDailyPuzzle(save(stale), TODAY, TODAY).daily).toEqual({ attempts: [], streak: 0 });
  });
});

it('fredagsbrettet har målet testene bygger på', () => {
  expect(dailyPuzzle('2027-01-01', DAILY_VERSION)).toMatchObject({ target: 4, rule: { tool: 'rotate', length: 5 } });
});
