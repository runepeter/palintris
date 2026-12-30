import type { Page } from '@playwright/test';
// TestHook is the real window.__palintris shape (src/scenes/hookTypes.ts); importing
// it here (type-only, no Phaser/Vite pulled in) also brings in its declare global,
// so specs' window.__palintris stays in sync instead of duplicating the shape.
import type { TestHook } from '../src/scenes/hookTypes';

export interface Hook {
  slot(i: number): Promise<ReturnType<TestHook['screenLayout']>['slots'][number]>;
  view(): Promise<ReturnType<TestHook['view']>>;
  feedback(): Promise<ReturnType<TestHook['feedback']>>;
  screenLayout(): Promise<ReturnType<TestHook['screenLayout']>>;
  menu(): Promise<ReturnType<TestHook['menu']>>;
  zones(): Promise<ReturnType<TestHook['zones']>>;
  busy(): Promise<boolean>;
  state(): Promise<ReturnType<TestHook['state']>>;
  clockMs(): Promise<number>;
  bannerVisible(): Promise<boolean>;
  introVisible(): Promise<boolean>;
  dismissIntro(): Promise<void>;
  waitIdle(): Promise<unknown>;
}

export const hook = (page: Page): Hook => ({
  slot: (i: number) =>
    page.evaluate((idx) => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      const slot = window.__palintris.screenLayout().slots[idx];
      if (slot === undefined) throw new Error(`slot ${idx} finnes ikke`);
      return slot;
    }, i),
  view: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.view();
    }),
  feedback: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.feedback();
    }),
  screenLayout: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.screenLayout();
    }),
  menu: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.menu();
    }),
  zones: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.zones();
    }),
  busy: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.busy();
    }),
  state: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.state();
    }),
  clockMs: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.clockMs();
    }),
  bannerVisible: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.bannerVisible();
    }),
  introVisible: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      return window.__palintris.introVisible();
    }),
  dismissIntro: () =>
    page.evaluate(() => {
      if (window.__palintris === undefined) throw new Error('__palintris mangler');
      window.__palintris.dismissIntro();
    }),
  waitIdle: () => page.waitForFunction(() => window.__palintris !== undefined && !window.__palintris.busy()),
});

/**
 * Klokken går videre mellom avlesning og pauseAt, så en treg maskin kan passere målet.
 * pauseAt stopper klokken før den kaster, så andre forsøk leser en stillestående klokke.
 */
export const pauseClock = async (page: Page, aheadMs = 1000): Promise<void> => {
  const pause = async (): Promise<void> => page.clock.pauseAt(await page.evaluate((ms) => Date.now() + ms, aheadMs));
  try {
    await pause();
  } catch (error) {
    if (!String(error).includes('Cannot fast-forward to the past')) throw error;
    await pause();
  }
};

export const pauseAnimationClock = async (page: Page): Promise<void> => {
  await pauseClock(page);
  await page.clock.runFor(32);
};

export const drag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> => {
  // Klokken installeres før sidelast. Native input skal ikke bli langtrykk på treg CI-GPU.
  await pauseAnimationClock(page);
  try {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.clock.runFor(16);
    await page.mouse.move(from.x + (to.x - from.x) / 2, from.y + (to.y - from.y) / 2);
    await page.clock.runFor(16);
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.clock.runFor(16);
    await page.mouse.up();
  } finally {
    await page.clock.resume();
  }
};

export const tap = async (page: Page, p: { x: number; y: number }): Promise<void> => {
  await page.mouse.click(p.x, p.y);
};

/** Legger rammen med fast lengde over utsnittet og velger handlingen i menyen. */
export const playFixed = async (page: Page, from: number, to: number, action: 'mirror' | 'rotateLeft' | 'rotateRight'): Promise<void> => {
  const h = hook(page);
  await h.waitIdle();
  await tap(page, await h.slot(from + Math.floor((to - from) / 2)));
  await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
  const button = (await h.menu())?.find((item) => item.action === action);
  if (button === undefined) throw new Error(`menyen mangler ${action}`);
  await tap(page, button);
};

/** Lukker introoverlayet hvis det er synlig ved sidelast, ellers no-op. */
export const dismissIntroIfVisible = async (page: Page): Promise<void> => {
  const h = hook(page);
  if (await h.introVisible()) await h.dismissIntro();
};

/** Legger rammen rundt utsnittet som starter i `from`, på et brett med fast lengde, og velger verktøyet. */
export const playFixed = async (page: Page, from: number, length: number): Promise<void> => {
  const h = hook(page);
  await tap(page, await h.slot(from + Math.floor((length - 1) / 2)));
  await page.waitForFunction(() => window.__palintris?.state().name === 'menu');
  const button = (await h.menu())?.[0];
  if (button === undefined) throw new Error('mangler verktøy');
  await tap(page, button);
};

/** Roterer et utsnitt slik en spiller gjør: trykk på første og siste brikke, så på Venstre eller Høyre. */
export const rotateSegment = async (page: Page, from: number, to: number, dir: 'left' | 'right'): Promise<void> => {
  const h = hook(page);
  await tap(page, await h.slot(from));
  await tap(page, await h.slot(to));
  const action = dir === 'left' ? 'rotateLeft' : 'rotateRight';
  const item = (await h.menu())?.find((entry) => entry.action === action);
  if (item === undefined) throw new Error(`Mangler ${action} i menyen`);
  await tap(page, item);
};

export const rotateWhole = async (page: Page, dir: 'left' | 'right'): Promise<void> =>
  rotateSegment(page, 0, (await hook(page).view()).tiles.length - 1, dir);
