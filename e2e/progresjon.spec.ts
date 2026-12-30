import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import type Phaser from 'phaser';
import { expect, test, type Page } from '@playwright/test';
import { rulesFor, type Level } from '../src/core/level';
import { solve } from '../src/core/solver';
import { defaultSave, SAVE_KEY, type SaveData } from '../src/core/storage';
import { drag, hook, pauseClock } from './helpers';
import { startJourney, waitForSceneFrame } from './menu-navigation';

type SceneWindow = Window & { progressScene: Phaser.Scene };
const campaign = JSON.parse(readFileSync('src/content/campaign.v1.json', 'utf8')) as { levels: Level[] };
const star = { stars: 3, contentVersion: 1 };
const levelIds = (world: number, count: number): string[] => Array.from({ length: count }, (_, i) => `w${world}-${String(i + 1).padStart(2, '0')}`);

const texts = (page: Page): Promise<string[]> => page.evaluate(() => {
  const walk = (objects: Phaser.GameObjects.GameObject[]): string[] => objects.flatMap(object => {
    if ('visible' in object && object.visible === false) return [];
    if (object.type === 'Text') return [(object as Phaser.GameObjects.Text).text];
    return object.type === 'Container' ? walk((object as Phaser.GameObjects.Container).list) : [];
  });
  return walk((window as unknown as SceneWindow).progressScene.children.list);
});

const enter = async (page: Page, stars: readonly string[], introsSeen: readonly string[], expected: string, extra: Partial<SaveData> = {}): Promise<void> => {
  const base = defaultSave();
  const data: SaveData = { ...base, stars: Object.fromEntries(stars.map(id => [id, star])), introsSeen: [...introsSeen], settings: { ...base.settings, reducedMotion: true }, ...extra };
  await page.addInitScript(({ key, value }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, { key: SAVE_KEY, value: JSON.stringify(data) });
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\nObject.defineProperty(window, 'progressScene', { get: () => game.scene.getScenes(true).find(scene => scene.scene.key !== 'Boot') });` });
  });
  await page.goto('/');
  await expect(page.getByRole('status')).toBeHidden();
  await waitForSceneFrame(page);
  await startJourney(page);
  await page.waitForFunction(id => window.__palintris?.levelId === id, expected);
};

const capture = async (page: Page, name: string): Promise<void> => {
  const directory = `/tmp/palintris-progresjon-${process.env['PALINTRIS_CAPTURE_PHASE'] ?? 'after'}`;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: `${directory}/${name}.png`, scale: 'css' });
};

const solveWithSwaps = async (page: Page, level: Level): Promise<void> => {
  const board = hook(page);
  for (let n = 0; n < level.budget; n++) {
    await board.waitIdle();
    const view = await board.view();
    const result = solve({ rules: rulesFor(level), tiles: view.tiles, hand: view.hand, maxMoves: view.budgetLeft, limits: { states: 50000 }, includeFirstMove: true });
    if (result.status !== 'solved' || result.firstMove?.type !== 'swap') throw new Error('Mangler bytte');
    await drag(page, await board.slot(result.firstMove.a), await board.slot(result.firstMove.b));
    if (result.moves === 1) return;
  }
};

for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
  test(`w5-01-introen forklarer både joker og Fjern ved ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await enter(page, [...[1, 2, 3, 4].flatMap(world => levelIds(world, 12)), 'journey-quota-01', 'journey-center-01'],
      ['w1-01', 'w2-01', 'w3-01', 'w4-01', 'journey-quota-01', 'journey-center-01'], 'w5-01');
    await expect.poll(() => hook(page).introVisible()).toBe(true);
    await waitForSceneFrame(page);
    await capture(page, `intro-w5-01-${viewport.width}x${viewport.height}`);
    const shown = await texts(page);
    expect(shown.some(text => text.includes('Fjern') && !text.startsWith('Fjern ×'))).toBe(true);
    expect(shown.filter(text => text.endsWith('…'))).toEqual([]);
  });

  test(`resultatet forklarer et sterkt førsteforsøk ved ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.install();
    // Ett sterkt forsøk fra før: med dette blir det to av tre, og da vises begrepet.
    const earlier = { levelId: 'w1-03', contentVersion: 1, ordinal: 1, activeMs: 1000, movesMade: 1, undoCount: 0, end: { reason: 'solved' as const, movesUsed: 1 } };
    await enter(page, levelIds(1, 3), ['w1-01'], 'w1-04',
      { campaign: { firstAttempts: { 'w1-03': earlier }, access: { offeredCheckpoints: [], masteredWorlds: [] } } });
    const level = campaign.levels.find(l => l.id === 'w1-04');
    if (level === undefined) throw new Error('w1-04');
    await solveWithSwaps(page, level);
    await expect.poll(() => texts(page)).toContain('Spill igjen');
    await page.clock.runFor(600);
    await waitForSceneFrame(page);
    await capture(page, `result-strong-${viewport.width}x${viewport.height}`);
    expect(await texts(page)).toContain('✓ Sterkt forsøk: på mål uten angre');
  });
}

const clickText = async (page: Page, text: string): Promise<void> => {
  const point = await page.evaluate(wanted => {
    const walk = (objects: Phaser.GameObjects.GameObject[]): { x: number; y: number }[] => objects.flatMap(object => {
      if ('visible' in object && object.visible === false) return [];
      if (object.type === 'Text' && (object as Phaser.GameObjects.Text).text === wanted) {
        const bounds = (object as Phaser.GameObjects.Text).getBounds();
        return [{ x: bounds.centerX, y: bounds.centerY }];
      }
      return object.type === 'Container' ? walk((object as Phaser.GameObjects.Container).list) : [];
    });
    return walk((window as unknown as SceneWindow).progressScene.children.list)[0] ?? null;
  }, text);
  if (point === null) throw new Error(`Mangler tekst: ${text}`);
  await page.mouse.click(point.x, point.y);
  await waitForSceneFrame(page);
};

for (const viewport of [{ width: 360, height: 640 }, { width: 360, height: 500 }, { width: 844, height: 390 }]) {
  test(`hjelpeknappen viser brettets verktøy og merkes ikke som sett ved ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await enter(page, [...levelIds(1, 12), 'w2-01'], ['w1-01', 'w2-01'], 'w2-02');
    await hook(page).waitIdle();
    await capture(page, `board-w2-02-${viewport.width}x${viewport.height}`);
    expect(await hook(page).introVisible()).toBe(false);
    await clickText(page, '?');
    await expect.poll(() => hook(page).introVisible()).toBe(true);
    await waitForSceneFrame(page);
    const shown = await texts(page);
    // Under 560 px høyde viser overlayet bare kortformen, uten tittel.
    if (viewport.height >= 560) {
      expect(shown).toContain('Slik spiller du');
      expect(shown.some(text => text.startsWith('Bytt: dra til naboen. Utsnitt: hold og dra.'))).toBe(true);
    } else expect(shown).toContain('Hold og dra: velg et utsnitt');
    expect(shown.filter(text => text.endsWith('…'))).toEqual([]);
    await capture(page, `help-w2-02-${viewport.width}x${viewport.height}`);
    await clickText(page, 'Skjønner');
    await expect.poll(() => hook(page).introVisible()).toBe(false);
    const save = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}') as SaveData, SAVE_KEY);
    expect(save.introsSeen).not.toContain('help');
    await page.keyboard.press('h');
    await expect.poll(() => hook(page).introVisible()).toBe(true);
  });
}

test('standardhånden viser bare verktøy brettet tillater', async ({ page }) => {
  await enter(page, [], [], 'w1-01');
  const shown = await texts(page);
  expect(shown.some(text => text.startsWith('Joker') || text.startsWith('Fjern'))).toBe(false);
  expect(shown).toEqual(expect.arrayContaining(['Angre', 'Nullstill']));
  const zones = await hook(page).zones();
  expect(zones.wild).toEqual({ x: -100, y: -100 });
  expect(zones.undo.x).toBeGreaterThan(0);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
  test(`siste speil avslutter reisen og viser vei videre ved ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.install();
    const allButLast = [...levelIds(1, 14), ...[2, 3, 4, 5, 6].flatMap(world => levelIds(world, 15)), 'journey-quota-01', 'journey-center-01'];
    await enter(page, allButLast, ['w1-01', 'w2-01', 'w3-01', 'w4-01', 'w5-01', 'w5-02', 'journey-quota-01', 'journey-center-01'], 'w1-15');
    const level = campaign.levels.find(l => l.id === 'w1-15');
    if (level === undefined) throw new Error('w1-15');
    await solveWithSwaps(page, level);
    await expect.poll(() => texts(page)).toContain('REISEN ER FULLFØRT');
    await page.clock.runFor(600);
    await waitForSceneFrame(page);
    await capture(page, `reisens-slutt-${viewport.width}x${viewport.height}`);
    const shown = await texts(page);
    expect(shown).toContain('Speilverdenen er åpen');
    expect(shown).toContain('★ 270 av 270 stjerner i alle 6 verdener');
    expect(shown).not.toContain('Verdenskart');
    expect(shown).not.toContain('NYTT SPEIL ÅPNET');
    await clickText(page, 'Utfordringer');
    await expect.poll(() => texts(page)).toContain('UTFORDRINGER');
  });
}

const showResult = async (page: Page, scene: string, data: object): Promise<string[]> => {
  await page.evaluate(({ key, value }) => { (window as unknown as SceneWindow).progressScene.scene.start(key, value); }, { key: scene, value: data });
  await page.waitForFunction(() => window.__palintris === undefined);
  await waitForSceneFrame(page);
  return texts(page);
};
const outcome = (stars: number, previousStars = 0): object => ({ stars, previousStars, nextLevelId: null, nextUnlocked: false, worldJustUnlocked: null });

test('resultatet sier hvilket nivå som er åpnet', async ({ page }) => {
  await enter(page, levelIds(1, 7), ['w1-01'], 'w1-08');
  const shown = await showResult(page, 'Result', { mode: 'campaign', levelId: 'w1-07', outcome: outcome(3), movesUsed: 1, target: 1 });
  expect(shown).toContain('VERDEN 1  ·  NIVÅ 7');
  expect(shown).toContain('NYTT SPEIL ÅPNET');
});

for (const [solved, title] of [[0, 'Tiden løp fra deg'], [3, 'Godt spilt']] as const) {
  test(`Blitz med ${solved} løste sier «${title}»`, async ({ page }) => {
    await enter(page, [], ['w1-01'], 'w1-01');
    await page.setViewportSize({ width: 360, height: 640 });
    expect(await showResult(page, 'BlitzResult', { solved, best: 5, isNewBest: false })).toContain(title);
    const width = await page.evaluate((text) => (window as unknown as SceneWindow).progressScene.children.list
      .filter((o): o is Phaser.GameObjects.Text => o.type === 'Text').find((o) => o.text === text)?.displayWidth, title);
    expect(width).toBeLessThanOrEqual(320);
  });
}

test('Daglig på mål fører videre til reisen; ellers er nytt forsøk hovedvalget', async ({ page }) => {
  await enter(page, levelIds(1, 3), ['w1-01'], 'w1-04');
  const daily = (stars: number): object => ({ mode: 'daily', levelId: 'daily', outcome: outcome(stars), movesUsed: 3, target: 2, timeMs: 1000 });
  const two = await showResult(page, 'Result', daily(2));
  expect(two).toContain('Nytt forsøk  →');
  expect(two).not.toContain('Fortsett reisen  →');
  const three = await showResult(page, 'Result', daily(3));
  expect(three).toContain('Daglig');
  await clickText(page, 'Fortsett reisen  →');
  await page.waitForFunction(() => window.__palintris?.levelId === 'w1-04');
});

test('Enter på Blitz-resultatet starter en ny runde, men ikke med trykket som var på vei da tiden gikk ut', async ({ page }) => {
  await page.clock.install();
  await enter(page, [], ['w1-01'], 'w1-01');
  await showResult(page, 'BlitzResult', { solved: 1, best: 5, isNewBest: false });
  await pauseClock(page, 1);
  await page.keyboard.press('Enter');
  await page.clock.runFor(50);
  expect(await page.evaluate(() => window.__palintris === undefined)).toBe(true);
  await page.clock.runFor(600);
  await page.keyboard.press('Enter');
  await page.clock.runFor(200);
  expect(await page.evaluate(() => window.__palintris?.mode)).toBe('blitz');
});
