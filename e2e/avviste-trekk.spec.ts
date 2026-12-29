import type Phaser from 'phaser';
import { expect, test, type Page } from '@playwright/test';
import { defaultSave, SAVE_KEY } from '../src/core/storage';
import { hook, pauseAnimationClock, playFixed } from './helpers';
import { startJourney } from './menu-navigation';

type BoardWindow = Window & { rejectScene: Phaser.Scene };

const enter = async (page: Page, id: string): Promise<void> => {
  const world = Number(id.slice(1, 2));
  const n = Number(id.slice(3));
  const stars: Record<string, { stars: 3; contentVersion: 1 }> = {};
  for (let w = 1; w <= world; w++) for (let i = 1; i <= (w === world ? n - 1 : 15); i++) stars[`w${w}-${String(i).padStart(2, '0')}`] = { stars: 3, contentVersion: 1 };
  for (const trial of ['journey-quota-01', 'journey-center-01']) stars[trial] = { stars: 3, contentVersion: 1 };
  const save = { ...defaultSave(), stars, introsSeen: ['w1-01', 'w2-01', 'w2-01-fast', 'w3-01', 'w4-01'] };
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: SAVE_KEY, value: JSON.stringify(save) });
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('status')).toBeHidden();
  await page.evaluate(async () => {
    const path = '/src/scenes/BoardScene.ts';
    const { BoardScene } = await import(path) as { BoardScene: { prototype: { create: (this: Phaser.Scene) => void } } };
    const original = BoardScene.prototype.create;
    BoardScene.prototype.create = function (): void {
      (window as unknown as BoardWindow).rejectScene = this;
      BoardScene.prototype.create = original;
      original.call(this);
    };
  });
  await startJourney(page);
  await page.waitForFunction((level) => window.__palintris?.levelId === level, id);
};

const hint = (page: Page, text: string): Promise<{ left: number; right: number } | null> => page.evaluate((wanted) => {
  const scene = (window as unknown as BoardWindow).rejectScene;
  const label = scene.children.list.find((o) => o.type === 'Text' && (o as Phaser.GameObjects.Text).text === wanted) as Phaser.GameObjects.Text | undefined;
  return label === undefined ? null : { left: label.x - label.displayWidth / 2, right: label.x + label.displayWidth / 2 };
}, text);

test('drag til en brikke som ikke er nabo, forklares uten å koste trekk', async ({ page }) => {
  await enter(page, 'w1-04');
  const h = hook(page);
  const from = await h.slot(0);
  const to = await h.slot(2);
  // Teksten toner ut etter 620 ms; klokken står stille til den er lest.
  await pauseAnimationClock(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.clock.runFor(16);
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2);
  await page.clock.runFor(16);
  await page.mouse.move(to.x, to.y);
  await page.mouse.up();
  await page.clock.runFor(32);
  expect(await hint(page, 'Ikke naboer')).not.toBeNull();
  expect((await h.view()).movesUsed).toBe(0);
});

test('bytte av like brikker er gratis og blir forklart', async ({ page }) => {
  await enter(page, 'w1-04');
  const h = hook(page);
  const before = await h.view();
  expect(before.tiles[2]?.symbol).toBe(before.tiles[3]?.symbol);
  const from = await h.slot(2);
  const to = await h.slot(3);
  await pauseAnimationClock(page);
  await page.mouse.click(from.x, from.y);
  await page.clock.runFor(16);
  await page.mouse.click(to.x, to.y);
  await page.clock.runFor(32);
  expect(await hint(page, 'Ingen endring · trekket er gratis')).not.toBeNull();
  await page.clock.runFor(1000);
  expect(await hint(page, 'Ingen endring · trekket er gratis')).not.toBeNull();
  expect(await h.view()).toMatchObject({ movesUsed: 0, canUndo: false });
});

test('lang feiltekst ved kanten holder seg på skjermen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await enter(page, 'w1-04');
  await pauseAnimationClock(page);
  await page.keyboard.press('Shift+ArrowRight');
  await page.clock.runFor(32);
  await page.keyboard.press('q');
  await page.clock.runFor(32);
  const text = 'Ikke på dette brettet · Tillatt: Bytt naboer';
  const box = await hint(page, text);
  expect(box).not.toBeNull();
  expect(box?.left).toBeGreaterThanOrEqual(0);
  expect(box?.right).toBeLessThanOrEqual(360);
});

test('banneret oppdaterer årsaken når siste trekk brukes', async ({ page }) => {
  await enter(page, 'w2-07');
  const h = hook(page);
  const play = async (from: number, dir: 'left' | 'right'): Promise<void> => {
    await playFixed(page, from, from + 2, dir === 'left' ? 'rotateLeft' : 'rotateRight');
    await h.waitIdle();
  };
  const title = (): Promise<string | undefined> => page.evaluate(() => {
    const texts = (window as unknown as BoardWindow).rejectScene.children.list
      .flatMap((o) => o.type === 'Container' ? (o as Phaser.GameObjects.Container).list : [])
      .filter((o) => o.type === 'Text').map((o) => (o as Phaser.GameObjects.Text).text);
    return texts.find((text) => text === 'Tom for trekk' || text.endsWith('ikke nok'));
  });
  // Fram og tilbake gir samme brett med færre trekk igjen, til det akkurat kan løses.
  while ((await h.view()).budgetLeft > 3) await play(0, (await h.view()).movesUsed % 2 === 0 ? 'left' : 'right');
  await play(0, 'left');
  await expect.poll(title).toMatch(/ikke nok$/);
  await page.keyboard.press('z');
  await h.waitIdle();
  await expect.poll(title).toBeUndefined();
  // DBCBAACDA løses på tre trekk. Etter de to første gjenstår ett.
  await play(2, 'right');
  await play(0, 'right');
  await h.waitIdle();
  expect((await h.view()).budgetLeft).toBe(1);
  expect(await title()).toBeUndefined();
  await play(0, 'left');
  await expect.poll(title).toBe('Tom for trekk');
});
