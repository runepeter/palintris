import { expect, test, type Page } from '@playwright/test';
import type { MoveCommand } from '../src/core/commands';
import { SAVE_KEY } from '../src/core/storage';
import { solve } from '../src/core/solver';
import { FAST_LENGDE_LEVELS, FastLengdeMode } from '../src/game/modes/fastlengde';
import { dismissIntroIfVisible, hook, tap } from './helpers';
import { openChallenges, openFixedLength } from './menu-navigation';

const mode = new FastLengdeMode();

const open = async (page: Page, id: string): Promise<void> => {
  await page.goto(`/?mode=fastlengde&level=${id}`);
  await page.waitForFunction((level) => window.__palintris?.levelId === level, id);
  await dismissIntroIfVisible(page);
  await hook(page).waitIdle();
};

const nextMove = async (page: Page, id: string): Promise<Extract<MoveCommand, { type: 'mirror' | 'rotate' }>> => {
  const level = mode.load(id);
  if (level === null) throw new Error(id);
  const { tiles, hand, budgetLeft } = await hook(page).view();
  const res = solve({ rules: level.rules, tiles, hand, maxMoves: budgetLeft, limits: { states: 50_000 }, includeFirstMove: true });
  if (res.status !== 'solved' || (res.firstMove?.type !== 'mirror' && res.firstMove?.type !== 'rotate')) throw new Error(`${id}: ${res.status}`);
  return res.firstMove;
};

/** Brikken som gir akkurat dette utsnittet når rammen legges rundt den. */
const handle = (from: number, to: number): number => from + Math.floor((to - from) / 2);

const play = async (page: Page, move: Extract<MoveCommand, { type: 'mirror' | 'rotate' }>): Promise<void> => {
  const h = hook(page);
  await tap(page, await h.slot(handle(move.from, move.to)));
  await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
  const action = move.type === 'mirror' ? 'mirror' : move.dir === 'left' ? 'rotateLeft' : 'rotateRight';
  const button = (await h.menu())?.find((b) => b.action === action);
  if (button === undefined) throw new Error(`mangler ${action}`);
  await tap(page, button);
};

for (const level of FAST_LENGDE_LEVELS) {
  test(`${level.id} løses på målet med trykk`, async ({ page }) => {
    await open(page, level.id);
    for (let i = 0; i < level.target; i++) {
      await play(page, await nextMove(page, level.id));
      if (i < level.target - 1) await hook(page).waitIdle();
    }
    await page.waitForFunction(() => window.__palintris === undefined || window.__palintris.view().solved);
  });
}

test('rammen følger fingeren, og Angre og Nullstill gjenoppretter brettet', async ({ page }) => {
  await open(page, 'fast-04');
  const h = hook(page);
  const start = (await h.view()).tiles.map((t) => t.id);
  const a = await h.slot(0);
  const b = await h.slot(7);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  const button = (await h.menu())?.[0];
  if (button === undefined) throw new Error('mangler Speil');
  await tap(page, button);
  await h.waitIdle();
  expect((await h.view()).tiles.map((t) => t.id)).toEqual([...start.slice(0, 4), ...start.slice(4).reverse()]);
  await tap(page, (await h.zones()).undo);
  await h.waitIdle();
  expect((await h.view()).tiles.map((t) => t.id)).toEqual(start);
  await play(page, { type: 'mirror', from: 1, to: 4 });
  await h.waitIdle();
  await tap(page, (await h.zones()).reset);
  await h.waitIdle();
  expect(await h.view()).toMatchObject({ movesUsed: 0 });
  expect((await h.view()).tiles.map((t) => t.id)).toEqual(start);
});

test('tastaturet løser første brett, og ingenting lagres', async ({ page }) => {
  await page.goto('/?mode=fastlengde&level=fast-01');
  await page.waitForFunction(() => window.__palintris?.levelId === 'fast-01');
  expect(await hook(page).introVisible()).toBe(true);
  const before = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
  await dismissIntroIfVisible(page);
  await hook(page).waitIdle();
  let from: number | null = null;
  for (let i = 0; i < 2; i++) {
    const move = await nextMove(page, 'fast-01');
    if (from === null) { await page.keyboard.press('ArrowRight'); from = 0; }
    while (from !== move.from) {
      const step = move.from > from ? 1 : -1;
      await page.keyboard.press(step > 0 ? 'ArrowRight' : 'ArrowLeft');
      from += step;
    }
    await page.keyboard.press('w');
    if (i === 0) await hook(page).waitIdle();
  }
  await page.waitForFunction(() => window.__palintris === undefined || window.__palintris.view().solved);
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(before);
});

test('prototypen åpnes fra Utfordringer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toBeHidden();
  await openChallenges(page);
  await openFixedLength(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'fast-01');
});

for (const [width, height] of [[360, 640], [390, 844], [844, 390]] as const) {
  test(`skjermbilder ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const shot = (name: string): Promise<Buffer> => page.screenshot({ path: `test-results/fast-${width}-${name}.png` });
    await page.goto('/?mode=fastlengde&level=fast-01');
    await page.waitForFunction(() => window.__palintris?.levelId === 'fast-01');
    await page.waitForTimeout(400);
    await shot('intro');
    for (const id of ['fast-05', 'fast-10']) {
      await open(page, id);
      const h = hook(page);
      await tap(page, await h.slot(2));
      await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
      await shot(id);
      const buttons = await h.menu();
      expect(buttons?.length).toBe(id === 'fast-05' ? 1 : 2);
      for (const b of buttons ?? []) {
        expect(b.x).toBeGreaterThan(39);
        expect(b.x).toBeLessThan(width - 39);
      }
    }
    await page.goto('/');
    await expect(page.getByRole('status')).toBeHidden();
    await openChallenges(page);
    await page.waitForTimeout(300);
    await shot('utfordringer');
  });
}

test('et trekk uten virkning er gratis', async ({ page }) => {
  await open(page, 'fast-01');
  await play(page, { type: 'mirror', from: 1, to: 4 });
  await page.waitForTimeout(100);
  expect((await hook(page).view()).movesUsed).toBe(0);
});

for (const [width, height] of [[375, 553], [360, 640], [390, 844], [844, 390]] as const) {
  test(`menyen dekker ingen brikker, og blindvei kan angres på ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const id of ['fast-05', 'fast-10']) {
      await open(page, id);
      const h = hook(page);
      for (const i of [0, 3, 7]) {
        await tap(page, await h.slot(i));
        await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
        const { slots, tile } = await h.screenLayout();
        for (const b of (await h.menu()) ?? []) expect(b.y + 25, `${id} ramme ${i} over hånden`).toBeLessThanOrEqual(height - 120);
        for (const b of (await h.menu()) ?? []) for (const slot of slots) {
          expect(Math.abs(b.x - slot.x) >= 39 + tile / 2 || Math.abs(b.y - slot.y) >= 25 + tile / 2, `${id} ramme ${i}`).toBe(true);
        }
      }
    }
    await open(page, 'fast-05');
    const h = hook(page);
    for (let i = 0; i < 9 && !(await h.bannerVisible()); i++) {
      await play(page, { type: 'mirror', from: i % 2 === 0 ? 0 : 3, to: i % 2 === 0 ? 3 : 6 });
      await h.waitIdle();
      await page.waitForTimeout(150);
    }
    expect(await h.bannerVisible()).toBe(true);
    await page.screenshot({ path: `test-results/fast-${width}-blindvei.png` });
    const used = (await h.view()).movesUsed;
    await tap(page, (await h.zones()).undo);
    await h.waitIdle();
    expect((await h.view()).movesUsed).toBe(used - 1);
  });
}

for (const [width, height, id, roomy] of [[640, 480, 'fast-10', true], [600, 400, 'fast-10', true], [568, 320, 'fast-03', false], [390, 480, 'fast-10', false]] as const) {
  test(`menyen holder seg unna brikker og hånd på lav flate ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, id);
    const h = hook(page);
    await tap(page, await h.slot(2));
    await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
    await page.screenshot({ path: `test-results/fast-lav-${width}.png` });
    const { slots, tile } = await h.screenLayout();
    // Uten ledig plass ved siden av eller under kan menyen ligge over brikkekanten, men aldri over symbolet.
    const part = roomy ? tile / 2 : 0;
    const buttons = (await h.menu()) ?? [];
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) {
      expect(b.y + 25).toBeLessThanOrEqual(height - 120);
      for (const slot of slots) {
        expect(Math.abs(b.x - slot.x) >= 39 + part || Math.abs(b.y - slot.y) >= 25 + part, `rute ${slot.index}`).toBe(true);
      }
    }
  });
}

for (const [width, height, id] of [[390, 560, 'fast-05'], [360, 640, 'fast-05'], [480, 360, 'fast-03'], [568, 320, 'fast-03'], [667, 375, 'fast-03']] as const) {
  test(`blindveibanneret kan leses på ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, id);
    const h = hook(page);
    for (let i = 0; i < 9 && !(await h.bannerVisible()); i++) {
      await play(page, { type: 'mirror', from: id === 'fast-05' ? i % 2 : 0, to: id === 'fast-05' ? i % 2 + 3 : 3 });
      await h.waitIdle();
      await page.waitForTimeout(150);
    }
    const check = async (name: string): Promise<void> => {
      await page.screenshot({ path: `test-results/fast-banner-${width}-${name}.png` });
      const box = await page.evaluate(() => window.__palintris?.bannerBox());
      if (box === null || box === undefined) throw new Error('mangler banner');
      expect(box.scale).toBeGreaterThanOrEqual(0.55);
      expect(box.textWidth).toBeLessThanOrEqual(box.width);
    };
    await check('vanlig');
    await page.keyboard.press('h');
    await page.waitForTimeout(100);
    await check('hjelp');
  });
}

for (const [width, height] of [[375, 553], [568, 320]] as const) {
  test(`prøvene kan åpnes uten å treffe Tilbake på ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('status')).toBeHidden();
    await openChallenges(page);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/fast-valg-${width}.png` });
    await openFixedLength(page);
    await page.waitForFunction(() => window.__palintris?.levelId === 'fast-01');
  });
}
