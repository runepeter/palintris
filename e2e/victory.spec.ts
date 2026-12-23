import { expect, test, type Page } from '@playwright/test';
import { defaultSave, SAVE_KEY } from '../src/core/storage';
import { dismissIntroIfVisible, hook, pauseClock, tap } from './helpers';
import { startJourney, waitForSceneFrame } from './menu-navigation';

// Phaser må få rendere mellom målepunktene; veggklokken avhenger av CI-maskinens GPU.
const advanceUntil = async (page: Page, condition: () => boolean): Promise<void> => {
  for (let elapsed = 0; elapsed <= 3000; elapsed += 16) {
    if (await page.evaluate(condition)) return;
    await page.clock.runFor(16);
  }
  throw new Error('Animasjonen nådde ikke forventet tilstand innen 3000 ms');
};

test('seieren viser speilet og sletter brikkene før resultatet', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?level=w1-01');
  const h = hook(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await dismissIntroIfVisible(page);
  await pauseClock(page);
  await tap(page, await h.slot(2));
  await tap(page, await h.slot(3));
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.__palintris?.view().solved)).toBe(true);
  expect(await h.busy()).toBe(true);
  await advanceUntil(page, () => window.__palintris?.renderedTiles().some((t) => t.alpha < 0.5) === true);
  expect(await page.evaluate(() => window.__palintris?.renderedTiles().some((t) => t.alpha > 0.9))).toBe(true);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.runFor(16);
  expect(await page.evaluate(() => {
    const h = window.__palintris;
    return h?.renderedTiles().every((t) => Math.abs(t.size - h.screenLayout().tile) < 0.01);
  })).toBe(true);
  await advanceUntil(page, () => window.__palintris?.renderedTiles().every((t) => t.alpha === 0) === true);
  expect((await h.view()).solved).toBe(true);
  await advanceUntil(page, () => window.__palintris === undefined);
});

test('meny under seierssekvensen avbryter overgangen til resultatet', async ({ page }) => {
  await page.goto('/?level=w1-01');
  const h = hook(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await dismissIntroIfVisible(page);
  await tap(page, await h.slot(2));
  await tap(page, await h.slot(3));
  await page.waitForFunction(() => window.__palintris?.view().solved);
  await page.mouse.click(42, 30);
  await page.waitForFunction(() => window.__palintris === undefined);
  await page.waitForTimeout(3000);
  await startJourney(page);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-02');
  expect((await h.view()).movesUsed).toBe(0);
});

test('redusert bevegelse toner ut uten å krympe brikkene', async ({ page }) => {
  const save = defaultSave();
  save.settings.reducedMotion = true;
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: SAVE_KEY, value: JSON.stringify(save) });
  await page.clock.install();
  await page.goto('/?level=w1-01');
  const h = hook(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await dismissIntroIfVisible(page);
  await pauseClock(page);
  await tap(page, await h.slot(2));
  await tap(page, await h.slot(3));
  await advanceUntil(page, () => window.__palintris?.renderedTiles().some((t) => t.alpha < 1 && t.alpha > 0) === true);
  expect(await page.evaluate(() => window.__palintris?.renderedTiles().every((t) => t.scaleY === 1))).toBe(true);
  await advanceUntil(page, () => window.__palintris === undefined);
});

test('tydelige trekk av gir en kortere seierssekvens', async ({ page }) => {
  await page.clock.install();
  const save = defaultSave();
  save.settings.clearAnimations = false;
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: SAVE_KEY, value: JSON.stringify(save) });
  await page.goto('/?level=w1-01');
  const h = hook(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await dismissIntroIfVisible(page);
  await pauseClock(page);
  await tap(page, await h.slot(2));
  await tap(page, await h.slot(3));
  expect((await h.view()).solved).toBe(true);
  await page.clock.runFor(1800);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
});

const solveFirstBoard = async (page: Page): Promise<void> => {
  await page.clock.install();
  await page.goto('/?level=w1-01');
  const h = hook(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await dismissIntroIfVisible(page);
  await pauseClock(page);
  await tap(page, await h.slot(2));
  await tap(page, await h.slot(3));
  expect((await h.view()).solved).toBe(true);
};

for (const [name, skip] of [
  ['trykk på brettet', (page: Page): Promise<void> => page.mouse.click(195, 420)],
  ['mellomrom', (page: Page): Promise<void> => page.keyboard.press('Space')],
] as const) {
  test(`${name} hopper over resten av seierssekvensen`, async ({ page }) => {
    await solveFirstBoard(page);
    // Siste trekk får lande først, så spilleren ser løsningen.
    await skip(page);
    await page.clock.runFor(100);
    expect(await page.evaluate(() => window.__palintris?.view().solved)).toBe(true);
    await page.clock.runFor(600);
    expect(await page.evaluate(() => window.__palintris?.view().solved)).toBe(true);
    await skip(page);
    await page.clock.runFor(100);
    expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
    // Samme trykk skal ikke også velge noe på resultatskjermen.
    await page.clock.runFor(3000);
    expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  });
}

test('raskt dobbelttrykk stopper på resultatet; et senere trykk går videre', async ({ page }) => {
  await solveFirstBoard(page);
  await page.clock.runFor(700);
  // Her ligger «Neste speil» på resultatskjermen.
  await page.mouse.click(195, 557);
  await page.clock.runFor(150);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.mouse.click(195, 557);
  await page.clock.runFor(600);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.mouse.click(195, 557);
  await page.clock.runFor(200);
  expect(await page.evaluate(() => window.__palintris !== undefined)).toBe(true);
});

for (const key of ['Enter', 'Space'] as const) {
  test(`${key} på resultatskjermen starter neste speil, men ikke rett etter at seieren ble hoppet over`, async ({ page }) => {
    await solveFirstBoard(page);
    await page.clock.runFor(700);
    await page.keyboard.press(key);
    await page.clock.runFor(150);
    expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
    await page.keyboard.press(key);
    await page.clock.runFor(600);
    expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
    await page.keyboard.press(key);
    await page.clock.runFor(200);
    expect(await page.evaluate(() => window.__palintris?.levelId)).toBe('w1-02');
  });
}

test('en tast som holdes inne fra seieren, starter ikke neste speil', async ({ page }) => {
  await solveFirstBoard(page);
  await page.clock.runFor(700);
  await page.keyboard.down('Enter');
  await page.clock.runFor(150);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.clock.runFor(600);
  // Et gjentatt trykk på samme tast sendes med repeat satt.
  await page.keyboard.down('Enter');
  await page.clock.runFor(200);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.keyboard.up('Enter');
});

test('spillet kan startes, spilles og føres videre med bare tastatur', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toBeHidden();
  const h = hook(page);
  // Nettleserens egne snarveier er ikke for spillet.
  await page.keyboard.press('Control+Enter');
  await waitForSceneFrame(page);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await h.waitIdle();
  expect(await h.introVisible()).toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(() => h.introVisible()).toBe(false);
  for (const key of ['KeyH', 'KeyH', 'KeyH', 'Escape']) {
    const before = await h.introVisible();
    await page.keyboard.press(key);
    await expect.poll(() => h.introVisible()).toBe(!before);
  }
  const swap = async (from: number): Promise<void> => {
    for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowLeft');
    for (let i = 0; i < from; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
  };
  await swap(2);
  await expect.poll(async () => (await h.view()).solved).toBe(true);
  await page.waitForFunction(() => window.__palintris === undefined);
  // Trykker til skjermen er klar; den tar ikke imot tasten før første bilde er tegnet.
  await expect.poll(async () => {
    await page.keyboard.press('Enter');
    return page.evaluate(() => window.__palintris?.levelId);
  }).toBe('w1-02');
});

test('Enter på Blitz-resultatet starter en ny runde, men ikke med trykket som var på vei da tiden gikk ut', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?mode=blitz');
  await page.waitForFunction(() => window.__palintris?.mode === 'blitz');
  await pauseClock(page);
  const h = hook(page);
  for (let i = 0; i < 200 && await page.evaluate(() => window.__palintris !== undefined); i++) {
    if (await h.introVisible()) await h.dismissIntro();
    await page.clock.runFor(1000);
  }
  await page.keyboard.press('Enter');
  await page.clock.runFor(200);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.clock.runFor(600);
  await page.keyboard.press('Enter');
  await page.clock.runFor(200);
  expect(await page.evaluate(() => window.__palintris?.mode)).toBe('blitz');
});

test('raske tastetrykk i samme bilde teller én gang hver', async ({ page }) => {
  await page.goto('/?level=w1-01');
  const h = hook(page);
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-01');
  await dismissIntroIfVisible(page);
  await h.waitIdle();
  // Ett bytte av brikke 2 og 3; et trykk levert om igjen ville byttet videre.
  await page.evaluate(() => {
    for (const [code, keyCode] of [['ArrowRight', 39], ['Space', 32], ['ArrowRight', 39]] as const) {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code, keyCode, bubbles: true }));
    }
  });
  await page.waitForTimeout(500);
  expect((await h.view()).tiles.map((tile) => tile.symbol).join('')).toBe('AABB');
  expect((await h.view()).movesUsed).toBe(1);
});
