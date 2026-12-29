import { expect, test, type Page } from '@playwright/test';
import { makeRules } from '../src/core/rules';
import { solve } from '../src/core/solver';
import { defaultSave, SAVE_KEY, type SaveData } from '../src/core/storage';
import { dismissIntroIfVisible, hook, tap } from './helpers';
import { openChallenges } from './menu-navigation';

/** 29. desember 2026: Roter 4, mål 3. */
const DAY = new Date('2026-12-29T12:00:00Z');
const RULES = makeRules(['rotate'], 4);
const TARGET = 3;

const open = async (page: Page): Promise<void> => {
  await page.goto('/?mode=daily');
  await page.waitForFunction(() => window.__palintris?.mode === 'daily');
  await hook(page).waitIdle();
};

/** Utfordringer og så Daglig, slik en spiller kommer dit. */
const openDaily = async (page: Page, width: number, height: number): Promise<void> => {
  await page.goto('/');
  await expect(page.getByRole('status')).toBeHidden();
  await openChallenges(page);
  const wide = height < 560 && width > height * 1.25;
  await page.mouse.click(width * 0.5, height * (wide ? 0.43 : 0.46));
  await page.waitForTimeout(400);
};

test('dagens brett løses på målet med dagens regel, og lagres med stjernegrunnlag', async ({ page }) => {
  await page.clock.install({ time: DAY });
  await open(page);
  expect(await hook(page).introVisible()).toBe(true);
  await dismissIntroIfVisible(page);
  const h = hook(page);
  for (let i = 0; i < TARGET; i++) {
    await h.waitIdle();
    const { tiles, hand } = await h.view();
    const res = solve({ rules: RULES, tiles, hand, maxMoves: TARGET - i, limits: { states: 50_000 }, includeFirstMove: true });
    if (res.status !== 'solved' || res.firstMove?.type !== 'rotate') throw new Error(res.status);
    const { from, dir } = res.firstMove;
    await tap(page, await h.slot(from + 1));
    await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
    const button = (await h.menu())?.find((b) => b.action === (dir === 'left' ? 'rotateLeft' : 'rotateRight'));
    if (button === undefined) throw new Error('mangler Roter');
    await tap(page, button);
  }
  await expect.poll(async () => (await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as SaveData, SAVE_KEY)).daily.attempts)
    .toMatchObject([{ puzzleId: 'daily-2026-12-29-v2', attempt: 1, moves: TARGET, target: TARGET }]);
});

test('et halvspilt brett fra den gamle versjonen erstattes uten at rekka ryker', async ({ page }) => {
  await page.clock.install({ time: DAY });
  const old = { puzzleId: 'daily-2026-12-28-v1', attempt: 1, moves: 2, timeMs: 9000, target: 2, completedAt: '2026-12-28T10:00:00.000Z' };
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
    key: SAVE_KEY,
    value: JSON.stringify({ ...defaultSave(), daily: { attempts: [old], streak: 1,
      inProgress: { puzzleId: 'daily-2026-12-29-v1', startedAt: '2026-12-29T09:00:00.000Z', elapsedMs: 5000, commands: [{ type: 'swap', a: 0, b: 1 }] } } }),
  });
  await open(page);
  expect((await hook(page).view()).movesUsed).toBe(0);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as SaveData, SAVE_KEY);
  expect(saved.daily).toEqual({ attempts: [old], streak: 1 });
});

for (const [width, height] of [[360, 640], [390, 844], [844, 390], [1440, 900]] as const) {
  test(`dagens regel vises på ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // Søndag: største brett og lengste mål.
    await page.clock.setFixedTime(new Date('2027-01-03T12:00:00Z'));
    const done = { puzzleId: 'daily-2027-01-03-v2', attempt: 1, moves: 12, timeMs: 754_000, target: 5, completedAt: '2027-01-03T10:00:00.000Z' };
    await page.addInitScript(({ key, value }) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, value); },
      { key: SAVE_KEY, value: JSON.stringify({ ...defaultSave(), daily: { attempts: [done], streak: 1 } }) });
    await openDaily(page, width, height);
    await page.screenshot({ path: `test-results/daglig-${width}-forside.png` });
    await open(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/daglig-${width}-intro.png` });
    await dismissIntroIfVisible(page);
    const h = hook(page);
    await h.waitIdle();
    expect((await h.view()).tiles).toHaveLength(10);
    await tap(page, await h.slot(4));
    await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
    await page.screenshot({ path: `test-results/daglig-${width}-brett.png` });
    for (const b of (await h.menu()) ?? []) {
      expect(b.x).toBeGreaterThan(39);
      expect(b.x).toBeLessThan(width - 39);
    }
  });
}
