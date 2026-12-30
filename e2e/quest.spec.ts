/* eslint-disable @typescript-eslint/no-non-null-assertion -- mangler testkroken, skal testen feile med en gang */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { MoveCommand } from '../src/core/commands';
import type { CampaignContent } from '../src/content/campaign';
import { rulesFor } from '../src/core/level';
import { solve } from '../src/core/solver';
import type { SessionView } from '../src/game/session';
import type { ButtonId } from '../src/vr/table';
import type {} from '../src/vr/hookTypes';

type Hand = 'left' | 'right';
type Mode = 'controller' | 'hand';
interface Point { readonly x: number; readonly y: number; readonly z: number }

// Playwright kan ikke importere JSON uten importattributt, så innholdet leses fra fil.
const campaign = JSON.parse(readFileSync('src/content/campaign.v2.json', 'utf8')) as CampaignContent;

test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const call = {
  view: (page: Page): Promise<SessionView> => page.evaluate(() => window.__palintrisVr!.view()),
  level: (page: Page): Promise<string> => page.evaluate(() => window.__palintrisVr!.levelId()),
  message: (page: Page): Promise<string> => page.evaluate(() => window.__palintrisVr!.message()),
  slot: (page: Page, i: number): Promise<Point> => page.evaluate((n) => window.__palintrisVr!.slot(n), i),
};

/** Venter til emulatoren har levert nye bilder, slik at posisjonen er lest av spillet. */
const frames = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((done) => {
  let left = 3;
  const step = (): void => { if (--left === 0) done(); else requestAnimationFrame(step); };
  requestAnimationFrame(step);
}));

const moveHand = async (page: Page, mode: Mode, hand: Hand, to: Point): Promise<void> => {
  await page.evaluate(({ mode, hand, to }) => {
    const device = window.__palintrisVr!.device!;
    if (mode === 'controller') {
      device.controllers[hand]!.position.set(to.x, to.y, to.z);
      return;
    }
    device.hands[hand]!.setPin({ anchor: 'grasp', target: [to.x, to.y, to.z] });
  }, { mode, hand, to });
  await frames(page);
};

const grip = async (page: Page, mode: Mode, hand: Hand, closed: boolean): Promise<void> => {
  // Fingre lukkes og åpnes gradvis. Terskelen er 0,9 inn og 0,7 ut, og gripepunktet flytter seg underveis.
  const steps = mode === 'controller' ? [closed ? 1 : 0] : closed ? [0.88, 1] : [0.72, 0.4, 0];
  for (const value of steps) {
    await page.evaluate(({ mode, hand, value }) => {
      const device = window.__palintrisVr!.device!;
      if (mode === 'controller') device.controllers[hand]!.updateButtonValue('trigger', value);
      else device.hands[hand]!.updatePinchValue(value);
    }, { mode, hand, value });
    await frames(page);
  }
};

const enterVr = async (page: Page, mode: Mode): Promise<void> => {
  // Inndata avhenger ikke av oppløsningen, og små bilder holder testen rask når CI tegner i programvare.
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/quest.html?emulator');
  await page.getByRole('button', { name: 'Start i VR' }).click();
  await page.evaluate((m) => { window.__palintrisVr!.device!.primaryInputMode = m; }, mode);
  await frames(page);
  await frames(page);
};

const press = async (page: Page, mode: Mode, id: ButtonId): Promise<void> => {
  await expect.poll(() => page.evaluate((b) => window.__palintrisVr!.button(b).visible, id)).toBe(true);
  await moveHand(page, mode, 'right', await page.evaluate((b) => window.__palintrisVr!.button(b), id));
  await grip(page, mode, 'right', true);
  await grip(page, mode, 'right', false);
};

/** Utfører et trekk slik en spiller ville gjort det: bytt med én hånd, resten med to. */
const perform = async (page: Page, mode: Mode, move: MoveCommand): Promise<void> => {
  if (move.type === 'swap') {
    await moveHand(page, mode, 'right', await call.slot(page, move.a));
    await grip(page, mode, 'right', true);
    await moveHand(page, mode, 'right', await call.slot(page, move.b));
    await grip(page, mode, 'right', false);
    return;
  }
  if (move.type !== 'rotate' && move.type !== 'mirror') throw new Error(`Ukjent trekk ${move.type}`);
  const a = await call.slot(page, move.from);
  const b = await call.slot(page, move.to);
  await moveHand(page, mode, 'left', a);
  await moveHand(page, mode, 'right', b);
  await grip(page, mode, 'left', true);
  await grip(page, mode, 'right', true);
  expect(await page.evaluate(() => window.__palintrisVr!.held())).toBe(2);
  if (move.type === 'mirror') {
    await moveHand(page, mode, 'left', { ...a, y: a.y + 0.14 });
    await moveHand(page, mode, 'right', { ...b, y: b.y - 0.14 });
  } else {
    const dx = move.dir === 'left' ? -0.12 : 0.12;
    await moveHand(page, mode, 'left', { ...a, x: a.x + dx });
    await moveHand(page, mode, 'right', { ...b, x: b.x + dx });
  }
  await grip(page, mode, 'left', false);
  await grip(page, mode, 'right', false);
};

const solveNext = (id: string, view: SessionView): MoveCommand => {
  const level = campaign.levels.find((l) => l.id === id)!;
  // Uten bytte velger løseren roter og speil, så to-håndsgestene faktisk brukes.
  const full = rulesFor(level);
  const maxMoves = level.budget - view.movesUsed;
  for (const ops of [[...full.allowedOps].filter((op) => op !== 'swap'), [...full.allowedOps]]) {
    if (ops.length === 0) continue;
    const res = solve({ rules: { ...full, allowedOps: new Set(ops) }, tiles: view.tiles, hand: view.hand, maxMoves, limits: { states: 50000 }, includeFirstMove: true });
    if (res.status === 'solved' && res.firstMove !== undefined) return res.firstMove;
  }
  throw new Error(`Fant ingen løsning på ${id}`);
};

for (const mode of ['controller', 'hand'] as const) {
  test(`alle brettene kan spilles i emulert Quest 2 med ${mode}`, async ({ page }) => {
    // Nesten 800 steg som hver venter på flere bilder. Med full suite ved siden av holder ikke 60 s.
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await enterVr(page, mode);
    const used = new Set<string>();
    for (const id of ['w1-01', 'w1-07', 'w2-01', 'w3-01', 'w3-04']) {
      expect(await call.level(page)).toBe(id);
      for (let view = await call.view(page); !view.solved; view = await call.view(page)) {
        const move = solveNext(id, view);
        used.add(move.type);
        await perform(page, mode, move);
        expect((await call.view(page)).movesUsed, `${id} ${JSON.stringify(move)}: ${await call.message(page)}`).toBe(view.movesUsed + 1);
      }
      await press(page, mode, 'next');
    }
    expect(await call.level(page)).toBe('w1-01');
    expect([...used].sort()).toEqual(['mirror', 'rotate', 'swap']);
    expect(errors).toEqual([]);
  });
}

test('åpnet fra ikonet starter spillet rett i VR, og kan startes igjen etter avslutning', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  // Finnes bare når siden er åpnet som installert app.
  await page.addInitScript(() => { Object.assign(window, { getDigitalGoodsService: () => Promise.reject(new Error('ingen butikk')) }); });
  await page.goto('/quest.html?emulator');
  const inVr = (): Promise<boolean> => page.evaluate(() => window.__palintrisVr?.device?.activeSession !== undefined);
  await expect.poll(inVr).toBe(true);
  await page.evaluate(() => window.__palintrisVr!.device!.activeSession!.end());
  await expect.poll(inVr).toBe(false);
  await page.getByRole('button', { name: 'Start i VR' }).click();
  await expect.poll(inVr).toBe(true);
});

test('steinene står så langt unna at armene får plass', async ({ page }) => {
  await enterVr(page, 'controller');
  const head = await page.evaluate(() => {
    const { x, z } = window.__palintrisVr!.device!.position;
    return { x, z };
  });
  for (let i = 0; i < (await call.view(page)).tiles.length; i++) {
    const at = await call.slot(page, i);
    expect(Math.hypot(at.x - head.x, at.z - head.z)).toBeCloseTo(1.05, 2);
  }
});

test('sentrering flytter verdenen med bordet, men lar gulvet ligge', async ({ page }) => {
  await enterVr(page, 'controller');
  await page.evaluate(() => {
    const device = window.__palintrisVr!.device!;
    device.position.set(0.6, 1.65, -0.4);
    device.quaternion.set(0, Math.sin(0.5), 0, Math.cos(0.5));
  });
  await frames(page);
  await press(page, 'controller', 'center');
  await frames(page);
  const { floor, portal } = await page.evaluate(() => window.__palintrisVr!.world());
  expect(floor).toBe(0);
  // Portalen står rett bak midten av rekken, sett fra spilleren.
  const row = [await call.slot(page, 1), await call.slot(page, 2)] as const;
  const middle = Math.atan2((row[0].x + row[1].x) / 2 - 0.6, (row[0].z + row[1].z) / 2 + 0.4);
  expect(Math.atan2(portal.x - 0.6, portal.z + 0.4)).toBeCloseTo(middle, 2);
  expect(middle).toBeCloseTo(Math.PI + 1 - 2 * Math.PI, 1);
});

test('portalen våkner når brettet er løst, og sovner på neste brett', async ({ page }) => {
  await enterVr(page, 'controller');
  const awake = (): Promise<number> => page.evaluate(() => window.__palintrisVr!.world().awake);
  expect(await awake()).toBe(0);
  await perform(page, 'controller', { type: 'swap', a: 2, b: 3 });
  await expect.poll(awake, { timeout: 15_000 }).toBeGreaterThan(0.9);
  await press(page, 'controller', 'next');
  await expect.poll(awake, { timeout: 15_000 }).toBeLessThan(0.1);
});

test('et avvist bytte forklares og koster ikke et trekk', async ({ page }) => {
  await enterVr(page, 'controller');
  await perform(page, 'controller', { type: 'swap', a: 0, b: 3 });
  expect(await call.message(page)).toContain('Bare naboer');
  expect((await call.view(page)).movesUsed).toBe(0);
});

test('systemmeny og bytte til hender slipper steinen uten å bruke trekk', async ({ page }) => {
  await enterVr(page, 'controller');
  const grabAndDrag = async (): Promise<void> => {
    await moveHand(page, 'controller', 'right', await call.slot(page, 2));
    await grip(page, 'controller', 'right', true);
    await moveHand(page, 'controller', 'right', await call.slot(page, 3));
    expect(await page.evaluate(() => window.__palintrisVr!.held())).toBe(1);
  };
  await grabAndDrag();
  await page.evaluate(() => window.__palintrisVr!.device!.updateVisibilityState('visible-blurred'));
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  await grip(page, 'controller', 'right', false);
  await page.evaluate(() => window.__palintrisVr!.device!.updateVisibilityState('visible'));
  await frames(page);
  expect((await call.view(page)).movesUsed).toBe(0);

  await grabAndDrag();
  await page.evaluate(() => { window.__palintrisVr!.device!.primaryInputMode = 'hand'; });
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  expect((await call.view(page)).movesUsed).toBe(0);
});

test('mister den ene hånden sporing, avbrytes grepet uten trekk', async ({ page }) => {
  await enterVr(page, 'controller');
  await moveHand(page, 'controller', 'right', await call.slot(page, 2));
  await grip(page, 'controller', 'right', true);
  await moveHand(page, 'controller', 'right', await call.slot(page, 3));
  await page.evaluate(() => { window.__palintrisVr!.device!.controllers.right!.connected = false; });
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  expect((await call.view(page)).movesUsed).toBe(0);
});

test('hele reisen kan også spilles med mus og én hånd utenfor VR', async ({ page }) => {
  await page.goto('/quest.html');
  await expect.poll(() => page.evaluate(() => window.__palintrisVr !== undefined)).toBe(true);
  const slot = (i: number): Promise<{ x: number; y: number }> => page.evaluate((n) => window.__palintrisVr!.slotScreen(n), i);
  const button = async (id: ButtonId): Promise<void> => {
    await expect.poll(() => page.evaluate((b) => window.__palintrisVr!.button(b).visible, id)).toBe(true);
    const at = await page.evaluate((b) => window.__palintrisVr!.button(b).screen, id);
    await page.mouse.click(at.x, at.y);
  };
  for (const id of ['w1-01', 'w1-07', 'w2-01', 'w3-01', 'w3-04']) {
    expect(await call.level(page)).toBe(id);
    for (let view = await call.view(page); !view.solved; view = await call.view(page)) {
      const move = solveNext(id, view);
      if (move.type === 'swap') {
        const [a, b] = [await slot(move.a), await slot(move.b)];
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 4 });
        await frames(page);
        await page.mouse.up();
      } else if (move.type === 'rotate' || move.type === 'mirror') {
        // Med fast lengde legger ett trykk rammen rundt steinen.
        const at = await slot(move.from + Math.floor((move.to - move.from) / 2));
        await page.mouse.click(at.x, at.y);
        await button(move.type === 'mirror' ? 'mirror' : move.dir === 'left' ? 'rotateLeft' : 'rotateRight');
      }
      expect((await call.view(page)).movesUsed, `${id} ${JSON.stringify(move)}: ${await call.message(page)}`).toBe(view.movesUsed + 1);
    }
    await button('next');
  }
  expect(await call.level(page)).toBe('w1-01');
});

test('angre og sentrer kan nås med mus', async ({ page }) => {
  await page.goto('/quest.html');
  await expect.poll(() => page.evaluate(() => window.__palintrisVr !== undefined)).toBe(true);
  const [a, b] = await page.evaluate(() => [window.__palintrisVr!.slotScreen(1), window.__palintrisVr!.slotScreen(2)] as const);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  expect((await call.view(page)).movesUsed).toBe(1);
  await frames(page);
  for (const id of ['undo', 'reset', 'center'] as const) {
    const at = await page.evaluate((n) => window.__palintrisVr!.button(n), id);
    expect(at.visible).toBe(true);
    expect(at.screen.y).toBeLessThan(700);
  }
  const undo = await page.evaluate(() => window.__palintrisVr!.button('undo').screen);
  await page.mouse.click(undo.x, undo.y);
  expect((await call.view(page)).movesUsed).toBe(0);
});

test('en hånd uten posisjon stopper verken bildet eller spillet', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enterVr(page, 'controller');
  await moveHand(page, 'controller', 'right', await call.slot(page, 2));
  await grip(page, 'controller', 'right', true);
  await moveHand(page, 'controller', 'right', await call.slot(page, 3));
  // WebXR gir null når kilden finnes, men ikke kan spores.
  await page.evaluate(() => new Promise<void>((done) => {
    const session = window.__palintrisVr!.device!.activeSession as unknown as XRSession;
    session.requestAnimationFrame((_, frame) => {
      const proto = Object.getPrototypeOf(frame) as object;
      const original = Object.getOwnPropertyDescriptor(proto, 'getPose')!;
      const hands = new Set<XRSpace>([...session.inputSources].map((source) => source.targetRaySpace));
      const getPose = original.value as (this: XRFrame, space: XRSpace, base: XRSpace) => XRPose;
      Object.defineProperty(proto, 'getPose', { ...original, value(this: XRFrame, space: XRSpace, base: XRSpace) {
        return hands.has(space) ? null : getPose.call(this, space, base);
      } });
      setTimeout(() => { Object.defineProperty(proto, 'getPose', original); }, 300);
      done();
    });
  }));
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  await page.waitForTimeout(400);
  await grip(page, 'controller', 'right', false);
  await perform(page, 'controller', { type: 'swap', a: 2, b: 3 });
  expect((await call.view(page)).movesUsed).toBe(1);
  expect(errors).toEqual([]);
});

test('sentrering midt i et tohåndsgrep bruker ikke et trekk', async ({ page }) => {
  await enterVr(page, 'controller');
  const [a, b] = [await call.slot(page, 1), await call.slot(page, 2)];
  await moveHand(page, 'controller', 'right', b);
  await grip(page, 'controller', 'right', true);
  await page.evaluate(() => {
    const device = window.__palintrisVr!.device!;
    device.position.set(-0.085, 1.2, 0);
    device.recenter();
  });
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  await grip(page, 'controller', 'right', false);
  expect(a.x).toBeLessThan(b.x);
  expect((await call.view(page)).movesUsed).toBe(0);
});

test('etter VR er brettet synlig på skjermen, og en ny økt kan startes', async ({ page }) => {
  await enterVr(page, 'controller');
  await page.evaluate(async () => {
    const device = window.__palintrisVr!.device!;
    device.quaternion.set(0, 0.707, 0, 0.707);
    await new Promise((r) => setTimeout(r, 200));
    await device.activeSession!.end();
  });
  await page.setViewportSize({ width: 1000, height: 600 });
  await expect.poll(async () => {
    const at = await page.evaluate(() => window.__palintrisVr!.slotScreen(1));
    return at.x > 0 && at.x < 1000 && at.y > 0 && at.y < 600;
  }).toBe(true);
  const [from, to] = await page.evaluate(() => [window.__palintrisVr!.slotScreen(2), window.__palintrisVr!.slotScreen(3)] as const);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // Uten ventetid: et raskt drag skal gjelde der musen slippes.
  await page.mouse.move(to.x, to.y);
  await page.mouse.up();
  expect((await call.view(page)).solved).toBe(true);
  await page.getByRole('button', { name: 'Start i VR' }).click();
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.device!.activeSession !== undefined)).toBe(true);
  await frames(page);
  await press(page, 'controller', 'next');
  expect(await call.level(page)).toBe('w1-07');
});

test('klokken kan gå bakover når VR avsluttes, uten at bildet stopper', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Brillene teller fra når bildet vises, siden fra når det tegnes. Forskyvningen er overdrevet.
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb): number => original((time) => cb(time - 5000));
  });
  await enterVr(page, 'controller');
  await perform(page, 'controller', { type: 'swap', a: 2, b: 3 });
  expect((await call.view(page)).solved).toBe(true);
  await page.evaluate(() => window.__palintrisVr!.device!.activeSession!.end());
  await page.setViewportSize({ width: 1000, height: 600 });
  await frames(page);
  await frames(page);
  expect(errors).toEqual([]);
  const next = await page.evaluate(() => window.__palintrisVr!.button('next').screen);
  await page.mouse.click(next.x, next.y);
  expect(await call.level(page)).toBe('w1-07');
});

test('et tomt grep låser ikke avtrekkeren på samme hånd', async ({ page }) => {
  await enterVr(page, 'controller');
  const squeeze = async (value: number): Promise<void> => {
    await page.evaluate((v) => window.__palintrisVr!.device!.controllers.right!.updateButtonValue('squeeze', v), value);
    await frames(page);
  };
  const stone = await call.slot(page, 2);
  await moveHand(page, 'controller', 'right', { ...stone, y: stone.y + 0.6 });
  await squeeze(1);
  await perform(page, 'controller', { type: 'swap', a: 2, b: 3 });
  await squeeze(0);
  expect((await call.view(page)).movesUsed).toBe(1);
});

test('høyreklikk og tapt musefangst låser ikke brettet', async ({ page }) => {
  await page.goto('/quest.html');
  await expect.poll(() => page.evaluate(() => window.__palintrisVr !== undefined)).toBe(true);
  const [a, b] = await page.evaluate(() => [window.__palintrisVr!.slotScreen(2), window.__palintrisVr!.slotScreen(3)] as const);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button: 'right' });
  expect(await page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  await page.mouse.up({ button: 'right' });

  await page.evaluate(() => document.querySelector('canvas')!.addEventListener('gotpointercapture', (e) => {
    (e.target as HTMLCanvasElement).releasePointerCapture(e.pointerId);
  }, { once: true }));
  await page.mouse.down();
  await page.mouse.move(a.x + 2, a.y);
  await page.mouse.move(a.x + 4, a.y);
  await expect.poll(() => page.evaluate(() => window.__palintrisVr!.held())).toBe(0);
  await page.mouse.up();

  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  expect((await call.view(page)).movesUsed).toBe(1);
});

test('spillet starter også når skriftene ikke kan lastes', async ({ page }) => {
  await page.route('**/fonts/**', (route) => route.abort());
  await page.goto('/quest.html');
  await expect.poll(() => page.evaluate(() => window.__palintrisVr !== undefined)).toBe(true);
});
