import { expect, test, type Page } from '@playwright/test';
import type { MoveCommand } from '../src/core/commands';
import { SAVE_KEY } from '../src/core/storage';
import { solve } from '../src/core/solver';
import { FAST_LENGDE_LEVELS, FastLengdeMode } from '../src/game/modes/fastlengde';
import { dismissIntroIfVisible, hook, tap } from './helpers';
import { openChallenges } from './menu-navigation';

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
  await open(page, 'fast-01');
  const before = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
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
  await page.mouse.click(195, 844 * 0.785 + 49);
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
