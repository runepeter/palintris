import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DAILY_CYCLE, DAILY_TARGETS, DAILY_VERSION } from '../../content/daily';
import { solve } from '../../core/solver';
import type { DailyAttempt, SaveData, StorageLike } from '../../core/storage';
import { defaultSave } from '../../core/storage';
import {
  bestAttempt,
  formatDailyDate,
  DAILY_BUDGET,
  dailyPuzzle,
  dailyPuzzleId,
  dailyShareText,
  displayStreak,
  parseDailyPuzzleId,
  sharedAttempt,
  streakAfter,
  utcDateKey,
} from '../daily';
import { DailyMode } from '../modes/daily';
import type { BoardMode } from '../modes/types';
import { SaveStore } from '../saveStore';

const mem = (): StorageLike => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

const attempt = (over: Partial<DailyAttempt> = {}): DailyAttempt => ({
  puzzleId: dailyPuzzleId('2026-09-08', 1),
  attempt: 1,
  moves: 3,
  timeMs: 65000,
  target: 2,
  completedAt: '2026-09-08T10:00:00.000Z',
  ...over,
});

describe('datonøkler og puslespill-id', () => {
  it('utcDateKey gir YYYY-MM-DD i UTC', () => {
    expect(utcDateKey(new Date('2026-09-08T23:30:00.000Z'))).toBe('2026-09-08');
    expect(utcDateKey(new Date('2026-01-01T00:00:00.000Z'))).toBe('2026-01-01');
  });

  it('dailyPuzzleId og parseDailyPuzzleId er rundtur', () => {
    const id = dailyPuzzleId('2026-09-08', 3);
    expect(parseDailyPuzzleId(id)).toEqual({ dateKey: '2026-09-08', contentVersion: 3 });
  });

  it('parseDailyPuzzleId gir null for ugyldig id', () => {
    expect(parseDailyPuzzleId('w1-01')).toBeNull();
    expect(parseDailyPuzzleId('daily-2026-9-8-v1')).toBeNull();
    expect(parseDailyPuzzleId('')).toBeNull();
  });
});

describe('dailyPuzzle', () => {
  const day = (dateKey: string, offset: number): string =>
    utcDateKey(new Date(Date.parse(`${dateKey}T00:00:00.000Z`) + offset * 86_400_000));

  it('gir et brett for alle datoer, også lenge før og etter i dag', () => {
    fc.assert(fc.property(fc.integer({ min: -20_000, max: 20_000 }), (offset) => {
      expect(dailyPuzzle(day('2026-12-29', offset), DAILY_VERSION)).not.toBeNull();
    }));
  });

  it('bytter regel hver dag, og følger ukens mål', () => {
    for (let i = 0; i < 400; i++) {
      const today = dailyPuzzle(day('2026-12-28', i), DAILY_VERSION);
      const tomorrow = dailyPuzzle(day('2026-12-28', i + 1), DAILY_VERSION);
      expect(today?.rule).not.toEqual(tomorrow?.rule);
      expect(today?.target).toBe(DAILY_TARGETS[i % 7]);
    }
  });

  it('gir samme brett igjen først etter et halvt år', () => {
    const first = dailyPuzzle('2026-12-29', DAILY_VERSION);
    expect(dailyPuzzle(day('2026-12-29', DAILY_CYCLE), DAILY_VERSION)).toBe(first);
    for (let i = 1; i < DAILY_CYCLE; i++) expect(dailyPuzzle(day('2026-12-29', i), DAILY_VERSION)).not.toBe(first);
  });

  it('gir null for ugyldig dato og for den gamle versjonen', () => {
    expect(dailyPuzzle('ikke-en-dato', DAILY_VERSION)).toBeNull();
    expect(dailyPuzzle('2026-02-30', DAILY_VERSION)).toBeNull();
    expect(dailyPuzzle('2026-12-29', 1)).toBeNull();
  });
});

describe('displayStreak', () => {
  const save = (attempts: readonly DailyAttempt[], streak: number): SaveData => ({
    ...defaultSave(),
    daily: { attempts: [...attempts], streak },
  });
  const solvedOn = (dates: readonly string[]): DailyAttempt[] =>
    dates.map((d) => attempt({ puzzleId: dailyPuzzleId(d, 1) }));

  const MON_TO_FRI = ['2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11'];

  it('viser rekka til og med i går når dagens brett er uløst', () => {
    // Løst man-fre, åpner lørdag uten å ha løst den: fem dager til og med fredag.
    expect(displayStreak(save(solvedOn(MON_TO_FRI), 5), '2026-09-12')).toBe(5);
  });

  it('viser lagret verdi når dagen er løst', () => {
    const attempts = solvedOn([...MON_TO_FRI, '2026-09-12']);
    expect(displayStreak(save(attempts, 6), '2026-09-12')).toBe(6);
  });

  it('viser 0 når kjeden er brutt, i stedet for den lagrede verdien', () => {
    // Man-fre løst, så helgen hoppet over: mandag skal ikke fortsatt si 5.
    expect(displayStreak(save(solvedOn(MON_TO_FRI), 5), '2026-09-14')).toBe(0);
  });

  it('teller flere forsøk samme dag som én', () => {
    const attempts = [
      ...solvedOn(MON_TO_FRI),
      attempt({ puzzleId: dailyPuzzleId('2026-09-11', 1), attempt: 2 }),
    ];
    expect(displayStreak(save(attempts, 5), '2026-09-12')).toBe(5);
  });
});

describe('dailyShareText', () => {
  it('har tre linjer med trekk, mål, tid og ruter', () => {
    const text = dailyShareText(attempt());
    expect(text).toBe(
      ['Palintris Daglig · 8. september', '3 trekk · mål 2 · 1:05 · forsøk 1', '🟩🟩🟨'].join('\n')
    );
  });

  it('nevner dagens regel', () => {
    const text = dailyShareText(attempt({ puzzleId: dailyPuzzleId('2026-12-29', DAILY_VERSION) }));
    expect(text.split('\n')[0]).toBe('Palintris Daglig · 29. desember · Roter 4');
  });

  it('gir bare grønne ruter når målet er nådd', () => {
    const lines = dailyShareText(attempt({ moves: 2, target: 2, timeMs: 9000, attempt: 2 })).split('\n');
    expect(lines[1]).toBe('2 trekk · mål 2 · 0:09 · forsøk 2');
    expect(lines[2]).toBe('🟩🟩');
  });
});

describe('streakAfter', () => {
  it('teller sammenhengende dager til og med datoen', () => {
    const attempts = ['2026-09-06', '2026-09-07', '2026-09-08'].map((d) =>
      attempt({ puzzleId: dailyPuzzleId(d, 1) })
    );
    expect(streakAfter(attempts, '2026-09-08')).toBe(3);
  });

  it('brytes av en dag uten forsøk', () => {
    const attempts = ['2026-09-05', '2026-09-07', '2026-09-08'].map((d) =>
      attempt({ puzzleId: dailyPuzzleId(d, 1) })
    );
    expect(streakAfter(attempts, '2026-09-08')).toBe(2);
  });

  it('er 0 når dagen selv mangler forsøk', () => {
    const attempts = [attempt({ puzzleId: dailyPuzzleId('2026-09-07', 1) })];
    expect(streakAfter(attempts, '2026-09-08')).toBe(0);
  });

  it('teller flere forsøk samme dag som én', () => {
    const attempts = [
      attempt({ puzzleId: dailyPuzzleId('2026-09-08', 1), attempt: 1 }),
      attempt({ puzzleId: dailyPuzzleId('2026-09-08', 1), attempt: 2 }),
    ];
    expect(streakAfter(attempts, '2026-09-08')).toBe(1);
  });
});

describe('bestAttempt', () => {
  it('velger færrest trekk, så minst tid', () => {
    const id = dailyPuzzleId('2026-09-08', 1);
    const attempts = [
      attempt({ puzzleId: id, attempt: 1, moves: 4, timeMs: 1000 }),
      attempt({ puzzleId: id, attempt: 2, moves: 3, timeMs: 9000 }),
      attempt({ puzzleId: id, attempt: 3, moves: 3, timeMs: 5000 }),
      attempt({ puzzleId: dailyPuzzleId('2026-09-07', 1), attempt: 1, moves: 1, timeMs: 100 }),
    ];
    expect(bestAttempt(attempts, id)?.attempt).toBe(3);
  });

  it('gir undefined uten forsøk på puslespillet', () => {
    expect(bestAttempt([], dailyPuzzleId('2026-09-08', 1))).toBeUndefined();
  });
});

describe('sharedAttempt', () => {
  it('velger første fullførte forsøk, ikke det beste', () => {
    const id = dailyPuzzleId('2026-09-08', 1);
    const attempts = [
      attempt({ puzzleId: id, attempt: 1, moves: 6, timeMs: 9000 }),
      attempt({ puzzleId: id, attempt: 2, moves: 3, timeMs: 1000 }),
    ];
    expect(sharedAttempt(attempts, id)?.moves).toBe(6);
  });

  it('gir undefined når dagen ikke er fullført', () => {
    expect(sharedAttempt([], dailyPuzzleId('2026-09-08', 1))).toBeUndefined();
  });
});

describe('DailyMode', () => {
  const now = (): Date => new Date('2026-09-07T12:00:00.000Z');

  it('todayId følger klokken og innholdsversjonen', () => {
    const mode = new DailyMode(new SaveStore(mem()), DAILY_VERSION, now);
    expect(mode.todayId()).toBe(dailyPuzzleId('2026-09-07', DAILY_VERSION));
  });

  it('load gir tidtaking uten budsjettvisning', () => {
    const mode = new DailyMode(new SaveStore(mem()), DAILY_VERSION, now);
    const lvl = mode.load(mode.todayId());
    expect(lvl).not.toBeNull();
    if (lvl === null) return;
    expect(lvl.showBudget).toBe(false);
    expect(lvl.budget).toBe(DAILY_BUDGET);
    expect(lvl.id).toBe(mode.todayId());
    const asMode: BoardMode = mode;
    expect(asMode.isUnlocked(lvl.id)).toBe(true);
    expect(mode.load('w1-01')).toBeNull();
  });

  it('hver ukedag har ett verktøy med fast lengde, og løseren er enig i målet', () => {
    for (let i = 0; i < 7; i++) {
      const at = (): Date => new Date(Date.UTC(2026, 11, 28 + i, 12));
      const mode = new DailyMode(new SaveStore(mem()), DAILY_VERSION, at);
      const lvl = mode.load(mode.todayId())!;
      expect(lvl.rules.allowedOps.size).toBe(1);
      expect(lvl.rules.segmentLength).toBeGreaterThanOrEqual(3);
      const res = solve({ rules: lvl.rules, tiles: lvl.tiles, hand: lvl.hand, maxMoves: 6, limits: { states: 200_000 } });
      expect(res).toMatchObject({ status: 'solved', moves: lvl.target });
    }
  });

  it('rekka fortsetter for den som alt løste det gamle brettet samme dag', () => {
    const store = new SaveStore(mem());
    const old = ['2026-09-06', '2026-09-07'].map((d) => attempt({ puzzleId: dailyPuzzleId(d, 1) }));
    store.update((d) => ({ ...d, daily: { attempts: old, streak: 2 } }));
    const mode = new DailyMode(store, DAILY_VERSION, now);
    expect(displayStreak(store.data, '2026-09-07')).toBe(2);
    mode.onSolved(mode.todayId(), 5);
    expect(store.data.daily.streak).toBe(2);
    expect(store.data.daily.attempts.at(-1)?.attempt).toBe(1);
  });

  it('registrerer forsøk 1 og 2 og setter streak første dag', () => {
    const store = new SaveStore(mem());
    const mode = new DailyMode(store, DAILY_VERSION, now);
    const id = mode.todayId();
    const lvl = mode.load(id)!;

    const first = mode.onSolved(id, lvl.target, { timeMs: 12000 });
    expect(first.stars).toBe(3);
    expect(first.previousStars).toBe(0);
    expect(first.nextLevelId).toBeNull();
    expect(store.data.daily.attempts).toHaveLength(1);
    expect(store.data.daily.attempts[0]?.attempt).toBe(1);
    expect(store.data.daily.attempts[0]?.timeMs).toBe(12000);
    expect(store.data.daily.attempts[0]?.target).toBe(lvl.target);
    expect(store.data.daily.streak).toBe(1);

    const second = mode.onSolved(id, lvl.target + 3, { timeMs: 30000 });
    expect(store.data.daily.attempts).toHaveLength(2);
    expect(store.data.daily.attempts[1]?.attempt).toBe(2);
    expect(second.previousStars).toBe(3);
    expect(store.data.daily.streak).toBe(1);
  });

  it('bruker 0 ms når info mangler og fjerner inProgress', () => {
    const store = new SaveStore(mem());
    const mode = new DailyMode(store, DAILY_VERSION, now);
    const id = mode.todayId();
    store.update((d) => ({
      ...d,
      daily: {
        ...d.daily,
        inProgress: { puzzleId: id, startedAt: '2026-09-07T11:00:00.000Z', elapsedMs: 1, commands: [] },
      },
    }));
    expect(store.data.daily.inProgress).toBeDefined();

    const lvl = mode.load(id)!;
    mode.onSolved(id, lvl.target);
    expect(store.data.daily.inProgress).toBeUndefined();
    expect(store.data.daily.attempts[0]?.timeMs).toBe(0);
  });

  it('ukjent id gir null-utfall uten lagring', () => {
    const store = new SaveStore(mem());
    const mode = new DailyMode(store, DAILY_VERSION, now);
    const out = mode.onSolved('tull', 2);
    expect(out.stars).toBe(0);
    expect(store.data.daily.attempts).toHaveLength(0);
  });
});

describe('dato på norsk', () => {
  it('viser dag og måned uten ISO-format', () => {
    expect(formatDailyDate('2026-09-26')).toBe('26. september');
    expect(formatDailyDate('2026-01-01')).toBe('1. januar');
    expect(formatDailyDate('ugyldig')).toBe('');
  });
});
