import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { fbm } from '../world/noise';
import { buildScenery } from '../world/scenery';
import { Wake } from '../world/wake';

const EYE = 1.35;
const scenery = buildScenery();
const solids = [scenery.stone, scenery.leaves];
const points = function* (g: BufferGeometry): Generator<readonly [number, number, number]> {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) yield [p.getX(i), p.getY(i), p.getZ(i)];
};
const degrees = (r: number): number => (r * 180) / Math.PI;

describe('landskapet', () => {
  it('holder trekantbudsjettet for Quest 2', () => {
    const triangles = solids.reduce((sum, g) => sum + g.index!.count / 3, 0);
    expect(triangles).toBeLessThan(65_000);
  });

  it('har bare gyldige punkter', () => {
    for (const g of solids) expect([...points(g)].flat().every(Number.isFinite)).toBe(true);
  });

  it('lar plassen til spilleren, armene og bordet være tom', () => {
    const inside = solids.flatMap((g) => [...points(g)]).filter(([x, y, z]) => Math.hypot(x, z) < 2.5 && y > 0.03 && y < 6);
    expect(inside).toEqual([]);
    expect(scenery.glimmers.filter(({ at, size, drift }) => Math.hypot(at[0], at[2]) - size / 2 - drift < 2.5)).toEqual([]);
  });

  it('når over horisonten i alle retninger', () => {
    const highest = new Array<number>(120).fill(-90);
    for (const g of solids) for (const [x, y, z] of points(g)) {
      const bin = Math.floor((degrees(Math.atan2(x, -z)) + 180) / 3) % 120;
      highest[bin] = Math.max(highest[bin]!, degrees(Math.atan2(y - EYE, Math.hypot(x, z))));
    }
    expect(Math.min(...highest)).toBeGreaterThan(2);
  });
});

it('støyen gjentar seg, så mønsteret kan legges kant i kant', () => {
  for (const [x, y] of [[0.3, 1.7], [2.9, 0.1]] as const) expect(fbm(x + 4, y + 4, 2, 3, 4)).toBeCloseTo(fbm(x, y, 2, 3, 4), 9);
});

describe('oppvåkningen', () => {
  const run = (wake: Wake, solved: boolean, seconds: number): void => { for (let t = 0; t < seconds; t += 1 / 90) wake.step(solved, 1 / 90); };

  it('brer seg gradvis ut fra portalen og går tilbake', () => {
    const wake = new Wake(false);
    run(wake, true, 0.5);
    expect(wake.level).toBeGreaterThan(0.3);
    expect(wake.level).toBeLessThan(0.9);
    expect(wake.reach).toBeLessThan(9);
    run(wake, true, 5);
    expect(wake.level).toBe(1);
    expect(wake.reach).toBeGreaterThan(60);
    run(wake, false, 8);
    expect(wake).toMatchObject({ level: 0, reach: 0 });
  });

  it('sender en ny lysbølge også når neste brett løses raskt, uten at lyset hopper', () => {
    const wake = new Wake(false);
    run(wake, true, 5);
    let before = wake.level;
    while (wake.reach > 0) {
      before = wake.level;
      wake.step(false, 1 / 90);
    }
    expect(before).toBeLessThan(0.025);
    run(wake, true, 5);
    run(wake, false, 3);
    run(wake, true, 0.2);
    expect(wake.reach).toBeLessThan(5);
  });

  it('har ingen lysbølge ved redusert bevegelse, men toner fortsatt mykt', () => {
    const wake = new Wake(true);
    wake.step(true, 1 / 90);
    expect(wake.reach).toBeGreaterThan(200);
    expect(wake.level).toBeLessThan(0.1);
  });
});
