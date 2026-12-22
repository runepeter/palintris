import { describe, expect, it } from 'vitest';
import { StoneBody, type Target } from '../motion';

const at = (along: number, over: Partial<Target> = {}): Target => ({ along, y: 0, depth: 0, size: 1, held: false, ...over });

interface Sample { readonly along: number; readonly y: number; readonly depth: number; readonly yaw: number }

const run = (body: StoneBody, target: Target, seconds: number, fps = 90): { path: Sample[]; landings: number } => {
  const path: Sample[] = [];
  let landings = 0;
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    if (body.step(target, 1 / fps)) landings++;
    path.push({ along: body.along, y: body.y, depth: body.depth, yaw: body.yaw });
  }
  return { path, landings };
};

const resting = (along: number): StoneBody => {
  const body = new StoneBody();
  body.snap(at(along));
  return body;
};

const expectAtRest = (body: StoneBody, along: number): void => {
  expect(body.along).toBeCloseTo(along, 3);
  expect(body.y).toBeCloseTo(0, 3);
  expect(body.depth).toBeCloseTo(0, 3);
  for (const lean of [body.roll, body.pitch, body.yaw, body.squash]) expect(lean).toBeCloseTo(0, 2);
};

describe('StoneBody', () => {
  it('ligger helt stille når ingenting skjer', () => {
    const body = resting(0.2);
    const { path, landings } = run(body, at(0.2), 1);
    expect(path.every((p) => p.along === 0.2 && p.y === 0 && p.depth === 0)).toBe(true);
    expect(landings).toBe(0);
  });

  it('faller, spretter lavere og ender på hyllen', () => {
    const body = resting(0);
    body.drop(0.3, 0);
    const { path } = run(body, at(0), 2);
    const ys = path.map((p) => p.y);
    const hit = ys.findIndex((y) => y === 0);
    expect(hit).toBeGreaterThan(5);
    const bounce = Math.max(...ys.slice(hit));
    expect(bounce).toBeGreaterThan(0.005);
    expect(bounce).toBeLessThan(0.1);
    expect(Math.min(...ys)).toBe(0);
    expectAtRest(body, 0);
  });

  it('lar en stein som skal langt, hoppe over de andre og melde én landing', () => {
    const body = resting(-0.4);
    body.launch(0.8);
    expect(body.moving).toBe(true);
    const { path, landings } = run(body, at(0.4), 2);
    expect(body.moving).toBe(false);
    expect(Math.max(...path.map((p) => p.y))).toBeGreaterThan(0.12);
    expect(landings).toBe(1);
    expectAtRest(body, 0.4);
  });

  it('lar to naboer passere foran og bak hverandre', () => {
    const [a, b] = [resting(-0.0675), resting(0.0675)];
    a.launch(0.135);
    b.launch(-0.135);
    const pa = run(a, at(0.0675), 1.5).path;
    const pb = run(b, at(-0.0675), 1.5).path;
    const cross = pa.findIndex((p) => p.along >= 0);
    // Steinene er 2,2 cm tykke.
    expect((pb[cross]?.depth ?? 0) - (pa[cross]?.depth ?? 0)).toBeGreaterThan(0.03);
    expectAtRest(a, 0.0675);
    expectAtRest(b, -0.0675);
  });

  it('snur steinen én hel runde i en speiling og viser forsiden til slutt', () => {
    const body = resting(0.2);
    body.flip(1);
    const { path } = run(body, at(0.2), 2);
    expect(path.some((p) => Math.abs(p.yaw) > 2 && Math.abs(p.yaw) < 4)).toBe(true);
    expectAtRest(body, 0.2);
  });

  it('følger hånden tett, men med litt vekt', () => {
    const body = resting(0);
    body.step(at(0.2, { held: true }), 1 / 90);
    expect(body.along).toBeLessThan(0.2);
    run(body, at(0.2, { held: true }), 0.15);
    expect(Math.abs(body.along - 0.2)).toBeLessThan(0.01);
  });

  it('demper et kast så steinen ikke farer gjennom naboene', () => {
    const body = resting(0);
    for (let i = 1; i <= 20; i++) body.step(at(i * 0.02, { held: true }), 1 / 90);
    const { path } = run(body, at(0.4), 1.5);
    expect(Math.max(...path.map((p) => p.along))).toBeLessThan(0.45);
    expectAtRest(body, 0.4);
  });

  it('kan holdes under hyllen og finner tilbake', () => {
    const body = resting(0);
    run(body, at(0, { held: true, y: -0.1 }), 0.4);
    expect(body.y).toBeCloseTo(-0.1, 2);
    run(body, at(0), 2);
    expectAtRest(body, 0);
  });

  it('holder et dytt fra naboen innenfor mellomrommet mellom steinene', () => {
    const body = resting(0);
    body.nudge(1);
    const { path } = run(body, at(0), 1.5);
    const far = Math.max(...path.map((p) => Math.abs(p.along)));
    expect(far).toBeGreaterThan(0.004);
    expect(far).toBeLessThan(0.018);
    expectAtRest(body, 0);
  });

  it('gir samme sluttsted og tåler hakk i bildefrekvensen', () => {
    for (const fps of [10, 30, 72, 90]) {
      const body = resting(-0.4);
      body.launch(0.8);
      body.flip(-1);
      const { path } = run(body, at(0.4), 3, fps);
      expect(path.every((p) => Math.abs(p.along) < 0.6 && p.y < 0.4)).toBe(true);
      expectAtRest(body, 0.4);
    }
  });

  it('venter på tur før den faller inn', () => {
    const body = resting(0);
    body.drop(0.3, 0.2);
    run(body, at(0), 0.15);
    expect(body.y).toBe(0.3);
    expect(body.size).toBe(0);
    run(body, at(0), 2);
    expect(body.size).toBeCloseTo(1, 2);
  });
});
