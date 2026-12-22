import type { Vector3 } from 'three';
import { clamp01, mix, rgb, smoothstep, type Rgb } from './noise';

/** Meter. Gulvet spilleren står på er y = 0. */
export const WATER = -0.42;
/** Øyehøyden bakte bilder er laget for. Sittende og stående er nær nok på rolig vann. */
export const EYE = 1.35;
export const PORTAL = { x: 0, y: 2.75, z: -9.5, inner: 1.75, outer: 2.4 } as const;

interface Lamp {
  readonly at: readonly [number, number, number];
  readonly color: Rgb;
  readonly reach: number;
}

export interface Post {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly top: number;
}

export const direction = (azimuth: number, elevation: number): readonly [number, number, number] => {
  const [a, e] = [(azimuth * Math.PI) / 180, (elevation * Math.PI) / 180];
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
};

export const MOON = direction(31, 33);
const MOONLIGHT: Rgb = [0.5, 0.74, 0.86];
const SKYLIGHT: Rgb = [0.13, 0.25, 0.31];
const BOUNCE: Rgb = [0.03, 0.09, 0.1];
const PORTAL_LIGHT: Rgb = [0.2, 1, 0.88];

/** Horisontfargen i skjermens fargerom. Himmelen i shaders.ts bruker de samme tallene, så fjell og himmel møtes uten kant. */
export const HORIZON = { front: [0.13, 0.42, 0.47], back: [0.06, 0.2, 0.26] } as const satisfies Record<string, Rgb>;

export const horizonAt = (x: number, z: number): Rgb => {
  const facing = -z / Math.max(1e-6, Math.hypot(x, z));
  return mix(HORIZON.back, HORIZON.front, (facing * 0.5 + 0.5) ** 3);
};

const display = (x: number): number => Math.pow(clamp01(x), 1 / 2.2);

export interface Lit {
  /** Farge i skjermens fargerom, ferdig med lys og tåke. */
  readonly night: Rgb;
  /** Det portalen legger til når brettet er løst. */
  readonly wake: Rgb;
}

/** Alt lys bakes i hjørnene. Quest 2 slipper da å regne lys, og scenen kan ha mange lamper. */
export class Light {
  readonly lamps: Lamp[] = [];
  readonly posts: Post[] = [];

  shade(p: Vector3, n: Vector3, albedo: Rgb, leaf: boolean, occlusion: number, gleam = 0): Lit {
    const facing = (x: number, y: number, z: number): number => {
      const dot = n.x * x + n.y * y + n.z * z;
      // Blader slipper lys gjennom og lyser fra begge sider.
      return leaf ? 0.35 + 0.5 * Math.abs(dot) : Math.max(0, dot);
    };
    const up = n.y * 0.5 + 0.5;
    const moon = facing(...MOON) * this.moonlit(p);
    const light: [number, number, number] = [0, 0, 0];
    for (const c of [0, 1, 2] as const) light[c] = (BOUNCE[c] + (SKYLIGHT[c] - BOUNCE[c]) * up) * occlusion + MOONLIGHT[c] * moon * (0.4 + 0.6 * occlusion);
    for (const { at, color, reach } of this.lamps) {
      const [dx, dy, dz] = [at[0] - p.x, at[1] - p.y, at[2] - p.z];
      const d = Math.max(0.001, Math.hypot(dx, dy, dz));
      if (d > reach) continue;
      const power = (0.25 + 0.75 * facing(dx / d, dy / d, dz / d)) * (1 - d / reach) ** 2;
      for (const c of [0, 1, 2] as const) light[c] += color[c] * power * 1.6;
    }
    const [dx, dy, dz] = [PORTAL.x - p.x, PORTAL.y - p.y, PORTAL.z - p.z];
    const d = Math.max(0.001, Math.hypot(dx, dy, dz));
    const portal = (0.12 + 0.88 * facing(dx / d, dy / d, dz / d)) / (1 + (d / 7) ** 2) * (0.5 + 0.5 * occlusion);
    // Vannkanten er våt og mørk.
    const wet = 0.45 + 0.55 * smoothstep(WATER, WATER + 0.35, p.y);

    const away = Math.hypot(p.x, p.z);
    // Tåken er tettest lavt over vannet, så åser og fjell skilles i lag.
    const haze = 1 - Math.exp(-((away / 48) ** 1.5));
    const fog = clamp01(haze * (1 - 0.4 * smoothstep(3, 34, p.y)) + 0.34 * smoothstep(12, 34, away) * smoothstep(9, 0, p.y));
    const night = mix(
      rgb((c) => display(albedo[c] * (wet * (light[c] + PORTAL_LIGHT[c] * portal * 0.4) * (1 - gleam * 0.5) + gleam * (0.32 + 0.3 * up)))),
      horizonAt(p.x, p.z), fog
    );
    const wake = rgb((c) => display(albedo[c] * PORTAL_LIGHT[c] * portal * 1.5 * wet) * 0.8 * (1 - fog));
    return { night, wake };
  }

  /** Søylene kaster måneskygge. Bare nære flater har tette nok hjørner til at det synes. */
  private moonlit(p: Vector3): number {
    if (Math.hypot(p.x, p.z) > 12) return 1;
    const flat = Math.hypot(MOON[0], MOON[2]);
    const [ux, uz] = [MOON[0] / flat, MOON[2] / flat];
    let lit = 1;
    for (const { x, z, radius, top } of this.posts) {
      const along = (x - p.x) * ux + (z - p.z) * uz;
      if (along < radius || p.y + (along * MOON[1]) / flat > top) continue;
      const side = Math.abs((x - p.x) * uz - (z - p.z) * ux);
      lit = Math.min(lit, 0.15 + 0.85 * smoothstep(radius * 0.7, radius * 1.4, side));
    }
    return lit;
  }
}
