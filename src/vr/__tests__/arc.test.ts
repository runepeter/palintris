import { describe, expect, it } from 'vitest';
import { pitchFor, RADIUS, rayToArc, slotAt, slotPose, tileFor, toArc } from '../arc';

describe('buen', () => {
  it('legger paret i samme avstand på hver side av kroppen', () => {
    for (const count of [4, 5, 8, 13]) {
      for (let i = 0; i < count; i++) {
        const left = slotPose(i, count);
        const right = slotPose(count - 1 - i, count);
        expect(left.x).toBeCloseTo(-right.x);
        expect(left.z).toBeCloseTo(right.z);
      }
    }
    expect(slotPose(2, 5).x).toBeCloseTo(0);
  });

  it('holder tretten steiner innen behagelig hodebevegelse', () => {
    expect(Math.abs(slotPose(0, 13).angle)).toBeLessThan((55 * Math.PI) / 180);
  });

  it('gir store steiner på dagens brett, og krymper dem først når rekken blir lang', () => {
    expect(tileFor(4)).toBeGreaterThan(0.11);
    expect(tileFor(8)).toBe(tileFor(4));
    expect(tileFor(13)).toBeLessThan(tileFor(8));
    for (const count of [4, 8, 13]) expect(tileFor(count)).toBeLessThan(pitchFor(count));
  });

  it('finner igjen plassen fra steinens posisjon', () => {
    for (let i = 0; i < 8; i++) expect(slotAt(toArc(slotPose(i, 8)), 8)).toBe(i);
  });

  it('gir ingen plass langt over, bak eller utenfor rekken', () => {
    const p = toArc(slotPose(0, 4));
    expect(slotAt({ ...p, y: p.y + 0.3 }, 4)).toBeNull();
    expect(slotAt({ ...p, depth: 0.3 }, 4)).toBeNull();
    expect(slotAt({ ...p, along: p.along - pitchFor(4) }, 4)).toBeNull();
  });

  it('treffer steinen strålen peker på', () => {
    const target = slotPose(6, 8);
    const origin = { x: 0.2, y: -0.1, z: -0.2 };
    const hit = rayToArc(origin, { x: target.x - origin.x, y: target.y - origin.y, z: target.z - origin.z });
    expect(hit).not.toBeNull();
    expect(slotAt(hit!, 8)).toBe(6);
  });

  it('gir ikke treff når strålen peker bort fra buen', () => {
    expect(rayToArc({ x: 0, y: 0, z: -RADIUS - 0.2 }, { x: 0, y: 0, z: -1 })).toBeNull();
    expect(rayToArc({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })).toBeNull();
  });

  it('gir ikke treff bak spilleren', () => {
    expect(slotAt(rayToArc({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })!, 8)).toBeNull();
  });
});
