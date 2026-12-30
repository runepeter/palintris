import { expect, test, type Page } from '@playwright/test';
import { hook, playFixed, tap } from './helpers';
import { waitForSceneFrame } from './menu-navigation';
import { defaultSave, SAVE_KEY } from '../src/core/storage';

test('Blitz trekker tid ved skip og laster spillbart neste brett', async ({ page }) => {
  await page.goto('/?mode=blitz');
  await page.waitForFunction(() => window.__palintris?.mode === 'blitz');
  const h = hook(page);
  await h.waitIdle();
  const firstId = await page.evaluate(() => window.__palintris?.levelId);
  const before = await h.clockMs();

  await tap(page, (await h.zones()).reset);
  await page.waitForFunction((id) => window.__palintris?.levelId !== id, firstId);
  await h.waitIdle();
  const after = await h.clockMs();

  expect(after).toBeLessThanOrEqual(before - 4_500);
  expect((await h.view()).solved).toBe(false);
  expect((await h.view()).movesUsed).toBe(0);
});

const start = async (page: Page, mode: 'blitz' | 'daily'): Promise<void> => {
  await page.goto(`/?mode=${mode}`);
  await page.waitForFunction((m) => window.__palintris?.mode === m, mode);
  await hook(page).waitIdle();
};

test('Blitz forklarer mål og verktøy én gang hver, og klokken venter så lenge', async ({ page }) => {
  await start(page, 'blitz');
  const h = hook(page);
  const seen = (): Promise<string[]> => page.evaluate((key) => (JSON.parse(localStorage.getItem(key) ?? '{}') as { introsSeen?: string[] }).introsSeen ?? [], SAVE_KEY);
  let count = 0;
  for (let i = 0; i < 5; i++) {
    const id = await page.evaluate(() => window.__palintris?.levelId);
    const shown = await h.introVisible();
    // Første brett forklares alltid, uansett hvilke verktøy køen starter med.
    if (i === 0) expect(shown).toBe(true);
    if (shown) {
      count++;
      const paused = await h.clockMs();
      await page.waitForTimeout(400);
      expect(await h.clockMs()).toBe(paused);
    }
    // Å hoppe over brettet er også å ha sett forklaringen. Knappen må være tegnet før den kan treffes.
    await waitForSceneFrame(page);
    await tap(page, (await h.zones()).reset);
    await page.waitForFunction((old) => window.__palintris?.levelId !== old, id);
    await h.waitIdle();
    expect(await seen()).toHaveLength(count);
  }
  expect(count).toBeLessThanOrEqual(2);
  if (await h.introVisible()) await h.dismissIntro();
  const free = await h.clockMs();
  await expect.poll(() => h.clockMs()).toBeLessThan(free);
  // Hjelpen man selv åpner, er ingen gratis pause.
  await page.keyboard.press('KeyH');
  await expect.poll(() => h.introVisible()).toBe(true);
  const running = await h.clockMs();
  await expect.poll(() => h.clockMs()).toBeLessThan(running);
});

/** 23. desember 2026 er regelen Speil 6. */
const DAY_LENGTH = 6;

test('et påbegynt dagsbrett får ikke forklaringen, for klokken går alt', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  await start(page, 'daily');
  const h = hook(page);
  await h.dismissIntro();
  await playFixed(page, 0, DAY_LENGTH - 1, 'mirror');
  await expect.poll(async () => (await h.view()).movesUsed).toBe(1);
  // Som en lagring fra før forklaringen fantes.
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) ?? '{}') as { introsSeen: string[] };
    localStorage.setItem(key, JSON.stringify({ ...save, introsSeen: [] }));
  }, SAVE_KEY);
  await start(page, 'daily');
  expect((await h.view()).movesUsed).toBe(1);
  expect(await h.introVisible()).toBe(false);
});

test('Daglig forklarer dagens regel første gang, men ikke igjen', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  await start(page, 'daily');
  const h = hook(page);
  expect(await h.introVisible()).toBe(true);
  await h.dismissIntro();
  await start(page, 'daily');
  expect(await h.introVisible()).toBe(false);
});

for (const [mode, explained] of [['blitz', false], ['daily', true]] as const) {
  // Fast lengde brukes annerledes enn utsnittene i kampanjen, så Daglig forklarer den likevel.
  test(`den som har lært Roter i kampanjen, får ${explained ? 'bare dagens regel' : 'ingen forklaring'} i ${mode}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
    await page.addInitScript(({ key, value }) => localStorage.setItem(key, value),
      { key: SAVE_KEY, value: JSON.stringify({ ...defaultSave(), introsSeen: ['w1-01', 'w2-01'] }) });
    await start(page, mode);
    expect(await hook(page).introVisible()).toBe(explained);
  });
}
