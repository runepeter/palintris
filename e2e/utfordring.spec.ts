import { expect, test, type Page } from '@playwright/test';
import { makeRules } from '../src/core/rules';
import { solve } from '../src/core/solver';
import { defaultSave, SAVE_KEY, type SaveData } from '../src/core/storage';
import { dismissIntroIfVisible, hook, playFixed, tap } from './helpers';
import { waitForSceneFrame } from './menu-navigation';

/** Brettet fra 1. januar 2027 er Roter 5 med mål 4, og åpnes fire dager senere. */
const NOW = new Date('2027-01-05T12:00:00Z');
const PUZZLE = 'daily-2027-01-01-v2';
const LINK = '/?utfordring=2027-01-01.2.4.3';
const RULES = makeRules(['rotate'], 5);
const TARGET = 4;

const save = (page: Page): Promise<SaveData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as SaveData, SAVE_KEY);

const openLink = async (page: Page, link = LINK): Promise<void> => {
  await page.goto(link);
  await expect(page.getByRole('status')).toBeHidden();
  await waitForSceneFrame(page);
};

/** Øverste knapp på Daglig-siden; `row` teller nedover. */
const dailyButton = async (page: Page, width: number, height: number, row: number): Promise<void> => {
  const pitch = 52 + 16;
  await page.mouse.click(width / 2, Math.min(height * 0.58, height - pitch * 2 - 26 - 20) + row * pitch);
  await waitForSceneFrame(page);
};

const playOptimal = async (page: Page, moves: number): Promise<void> => {
  for (let i = 0; i < moves; i++) {
    await hook(page).waitIdle();
    const { tiles, hand } = await hook(page).view();
    const res = solve({ rules: RULES, tiles, hand, maxMoves: TARGET, limits: { states: 200_000 }, includeFirstMove: true });
    if (res.status !== 'solved' || res.firstMove?.type !== 'rotate') throw new Error(res.status);
    await playFixed(page, res.firstMove.from, res.firstMove.to, res.firstMove.dir === 'left' ? 'rotateLeft' : 'rotateRight');
  }
};

for (const [width, height] of [[360, 640], [390, 844], [844, 390], [1440, 900]] as const) {
  test(`vennen tar utfordringen og sender svar på ${width}×${height}`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width, height });
    await page.clock.install({ time: NOW });
    await openLink(page);
    await page.screenshot({ path: `test-results/utfordring-${width}-lenke.png` });
    await dailyButton(page, width, height, 0);
    await page.waitForFunction(() => window.__palintris?.levelId === 'daily-2027-01-01-v2');
    await dismissIntroIfVisible(page);
    // To trekk og Nullstill er ett brukt forsøk; løsningen etterpå er det andre.
    await playOptimal(page, 2);
    await hook(page).waitIdle();
    await tap(page, (await hook(page).zones()).reset);
    await expect.poll(async () => (await hook(page).view()).movesUsed).toBe(0);
    await playOptimal(page, TARGET);
    await expect.poll(async () => (await save(page)).daily?.attempts)
      .toMatchObject([{ puzzleId: PUZZLE, moves: TARGET, restarts: 1, late: true }]);
    expect((await save(page)).daily.streak).toBe(0);
    await page.waitForFunction(() => window.__palintris === undefined);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/utfordring-${width}-resultat.png` });
    const landscape = height < 560;
    await page.mouse.click((landscape ? width / 2 + Math.min(170, width * 0.2) : width / 2), height * (landscape ? 0.39 : 0.66));
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toMatch(/4 trekk på forsøk 2 · mål 4[\s\S]*Her er svaret mitt[\s\S]*\?utfordring=2027-01-01\.2\.4\.2$/);
    await openLink(page);
    await page.screenshot({ path: `test-results/utfordring-${width}-avgjort.png` });
  });
}

test('dagens halvspilte brett overlever en utfordring, og menyen avslutter den', async ({ page }) => {
  await page.clock.install({ time: NOW });
  const today = { puzzleId: 'daily-2027-01-05-v2', startedAt: '2027-01-05T09:00:00.000Z', elapsedMs: 5000, commands: [{ type: 'reset' }] };
  await page.addInitScript(({ key, value }) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, value); },
    { key: SAVE_KEY, value: JSON.stringify({ ...defaultSave(), daily: { attempts: [], streak: 0, inProgress: today } }) });
  await openLink(page);
  await dailyButton(page, 390, 844, 0);
  await page.waitForFunction(() => window.__palintris?.levelId === 'daily-2027-01-01-v2');
  await dismissIntroIfVisible(page);
  await playOptimal(page, 1);
  expect((await save(page)).daily).toMatchObject({ inProgress: { puzzleId: PUZZLE }, paused: today });
  await openLink(page);
  await dailyButton(page, 390, 844, 2);
  await expect.poll(() => page.url()).not.toContain('utfordring');
  await page.goto('/?mode=daily');
  await page.waitForFunction(() => window.__palintris?.levelId === 'daily-2027-01-05-v2');
  expect((await save(page)).daily).toMatchObject({ inProgress: today, paused: { puzzleId: PUZZLE } });
});

test('en ugyldig lenke gir dagens brett med forklaring', async ({ page }) => {
  await page.clock.install({ time: NOW });
  await openLink(page, '/?utfordring=2027-01-01.1.4.3');
  await page.screenshot({ path: 'test-results/utfordring-ugyldig.png' });
  await dailyButton(page, 390, 844, 0);
  await page.waitForFunction(() => window.__palintris?.levelId === 'daily-2027-01-05-v2');
});
