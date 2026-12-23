export type Rgb = readonly [number, number, number];

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const rgb = (channel: (c: 0 | 1 | 2) => number): Rgb => [channel(0), channel(1), channel(2)];
export const smoothstep = (from: number, to: number, x: number): number => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Fast frø: verdenen er lik hver gang, så bilder og tester kan sammenlignes. */
export const random = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const wrap = (i: number, period: number): number => (period === 0 ? i : ((i % period) + period) % period);

/** Verdistøy 0–1. Med `period` gjentar x og y seg, så teksturen kan legges kant i kant. Kalles over en million ganger ved oppstart, derfor uten mellomlagring. */
export const noise = (x: number, y: number, z: number, periodX = 0, periodY = periodX): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const z0 = Math.floor(z);
  let u = x - xi;
  let v = y - yi;
  let w = z - z0;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const x0 = wrap(xi, periodX);
  const x1 = wrap(xi + 1, periodX);
  const y0 = wrap(yi, periodY);
  const y1 = wrap(yi + 1, periodY);
  const near = lerp(lerp(hash(x0, y0, z0), hash(x1, y0, z0), u), lerp(hash(x0, y1, z0), hash(x1, y1, z0), u), v);
  const far = lerp(lerp(hash(x0, y0, z0 + 1), hash(x1, y0, z0 + 1), u), lerp(hash(x0, y1, z0 + 1), hash(x1, y1, z0 + 1), u), v);
  return lerp(near, far, w);
};

export const fbm = (x: number, y: number, z: number, octaves: number, periodX = 0, periodY = periodX): number => {
  let sum = 0;
  let weight = 0;
  for (let i = 0, f = 1, a = 1; i < octaves; i++, f *= 2, a *= 0.5) {
    sum += a * noise(x * f, y * f, z * f + i * 17, periodX * f, periodY * f);
    weight += a;
  }
  return sum / weight;
};
