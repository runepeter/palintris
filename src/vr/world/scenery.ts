import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, LatheGeometry,
  Matrix4, OctahedronGeometry, PlaneGeometry, Quaternion, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { Builder } from './builder';
import { Light, PORTAL, WATER } from './light';
import { fbm, lerp, mix, noise, random, smoothstep, type Rgb } from './noise';

const STONE: Rgb = [0.23, 0.25, 0.235];
const DARK_STONE: Rgb = [0.12, 0.145, 0.15];
const MOSS: Rgb = [0.085, 0.17, 0.045];
const LEAF: Rgb = [0.09, 0.24, 0.07];
const FERN: Rgb = [0.12, 0.29, 0.09];
const BARK: Rgb = [0.13, 0.095, 0.06];
const GOLD: Rgb = [0.62, 0.4, 0.13];
const JADE: Rgb = [0.03, 0.09, 0.1];
/** Selvlysende flater er oppgitt i skjermens fargerom. */
const CRYSTAL: Rgb = [0.3, 0.78, 0.76];
const LAMPLIGHT: Rgb = [1, 0.72, 0.3];
const FALLS: Rgb = [0.36, 0.6, 0.66];
const INLAY: Rgb = [0.12, 0.42, 0.42];

const COURT = 7.5;
const PILLAR_TOP = 6.6;
const SPRING = 4.1;
const OCULUS = { y: 9.7, radius: 1.9 } as const;

/** Lysende punkter: ildfluer som svever, og faste glorier rundt lamper og krystaller. */
export interface Glimmer {
  readonly at: readonly [number, number, number];
  readonly color: Rgb;
  /** Meter. */
  readonly size: number;
  readonly drift: number;
}

export interface Scenery {
  readonly stone: BufferGeometry;
  readonly leaves: BufferGeometry;
  readonly glimmers: readonly Glimmer[];
}

const rad = (deg: number): number => (deg * Math.PI) / 180;
/** Retning 0 er rett fram mot portalen, positiv mot høyre. */
const around = (azimuth: number, r: number, y = 0): Vector3 => new Vector3(Math.sin(rad(azimuth)) * r, y, -Math.cos(rad(azimuth)) * r);
const at = (p: Vector3, scale: number | Vector3 = 1, turn = new Euler()): Matrix4 =>
  new Matrix4().compose(p, new Quaternion().setFromEuler(turn), typeof scale === 'number' ? new Vector3(scale, scale, scale) : scale);
/** Vender flaten i +z mot midten. */
const inward = (azimuth: number): Euler => new Euler(0, -rad(azimuth), 0);

const mossy = (base: Rgb, amount: number) => (p: Vector3, n: Vector3): Rgb => {
  const patch = fbm(p.x * 0.9, p.y * 0.9, p.z * 0.9, 3);
  const grows = smoothstep(0.42, 0.62, patch * 0.7 + n.y * 0.3 + amount - 0.5);
  const tint = 0.75 + 0.5 * noise(p.x * 2.3, p.y * 2.3, p.z * 2.3);
  const c = mix(base, MOSS, grows);
  return [c[0] * tint, c[1] * tint, c[2] * tint];
};

/** Steinhelle i en ring. Avfaset overkant fanger lyset. */
const ringSlab = (r0: number, r1: number, a0: number, a1: number, bottom: number, top: number, steps: number): BufferGeometry => {
  const bevel = 0.01;
  const rows: readonly (readonly [number, number, number])[] = [[r0, bottom, 0], [r0, top - bevel, 0], [r0 + bevel, top, 1], [r1 - bevel, top, 1], [r1, top - bevel, 0], [r1, bottom, 0]];
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    for (const [r, y, inset] of rows) {
      const pad = (inset * bevel) / r;
      const a = lerp(a0 + pad, a1 - pad, i / steps);
      pos.push(Math.sin(a) * r, y, -Math.cos(a) * r);
    }
  }
  const w = rows.length;
  for (let i = 0; i < steps; i++) for (let j = 0; j + 1 < w; j++) {
    const k = i * w + j;
    index.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
  }
  for (const [k, flip] of [[0, false], [steps * w, true]] as const) for (let j = 1; j + 1 < w; j++) index.push(k, k + (flip ? j + 1 : j), k + (flip ? j : j + 1));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

/** Rutenett fra en funksjon. Forsiden er der u går mot høyre og v oppover. */
const grid = (cols: number, rows: number, point: (u: number, v: number) => Vector3, repeat: readonly [number, number] = [1, 1]): BufferGeometry => {
  const g = new PlaneGeometry(1, 1, cols, rows);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const [u, v] = [uv.getX(i), uv.getY(i)];
    const p = point(u, v);
    pos.setXYZ(i, p.x, p.y, p.z);
    uv.setXY(i, u * repeat[0], v * repeat[1]);
  }
  g.computeVertexNormals();
  return g;
};

class Composer {
  readonly light = new Light();
  readonly stone = new Builder(this.light);
  readonly leaves = new Builder(this.light);
  readonly glimmers: Glimmer[] = [];
  private readonly rnd = random(20261222);

  build(): Scenery {
    // Lampene og søylene må være kjent før noe males, for lyset bakes med en gang.
    this.placeLights();
    this.platform();
    this.causeway();
    this.court();
    this.oculus();
    this.portal();
    this.shores();
    this.land();
    this.islands();
    this.greenery();
    this.fireflies();
    return { stone: this.stone.build(), leaves: this.leaves.build(), glimmers: this.glimmers };
  }

  private readonly pillars = [-163, -138, -112, -86, -62, -38, 38, 62, 86, 112, 138, 163].map((azimuth) => ({
    azimuth,
    // Måneskyggen og brukne buer forteller at hallen er en ruin. Broen bak og fronten er hele.
    top: azimuth === 86 ? 4.4 : azimuth === -138 ? 3.4 : PILLAR_TOP,
  }));

  private readonly crystals = [
    { azimuth: -27, r: 8.3, size: 0.95 }, { azimuth: 26, r: 8.6, size: 0.8 }, { azimuth: 74, r: 9.4, size: 1.1 }, { azimuth: -99, r: 8.9, size: 1.2 },
    { azimuth: -150, r: 8.4, size: 0.8 }, { azimuth: 126, r: 8.8, size: 0.9 }, { azimuth: -52, r: 6.4, size: 0.45 }, { azimuth: 100, r: 6.6, size: 0.4 },
  ];

  private readonly falls = [
    { azimuth: -30, r: 11.6, top: 3.1, width: 0.9 }, { azimuth: 31, r: 12, top: 3.6, width: 1 }, { azimuth: -74, r: 15, top: 7.5, width: 1.7 },
    { azimuth: 100, r: 16, top: 8.5, width: 1.6 }, { azimuth: -125, r: 14, top: 5.5, width: 1.2 },
  ];

  private readonly lanternPosts = [-1, 1].flatMap((side) => [3.5, 6.2].map((z) => new Vector3(side * 1.12, 0, z)));

  private placeLights(): void {
    for (const { azimuth, top } of this.pillars) {
      const p = around(azimuth, COURT);
      this.light.posts.push({ x: p.x, z: p.z, radius: 0.45, top });
      if (top < 4 || azimuth === 86) continue;
      const lamp = around(azimuth, COURT - 0.85, 2.75);
      this.light.lamps.push({ at: [lamp.x, lamp.y, lamp.z], color: [1, 0.5, 0.14], reach: 3.6 });
      const halo = around(azimuth, COURT - 0.62, 2.75);
      this.glimmers.push({ at: [halo.x, halo.y, halo.z], color: [0.5, 0.29, 0.09], size: 0.85, drift: 0 });
    }
    for (const p of this.lanternPosts) {
      this.light.lamps.push({ at: [p.x, 0.98, p.z], color: [1, 0.5, 0.14], reach: 2.8 });
      this.glimmers.push({ at: [p.x, 0.98, p.z], color: [0.5, 0.29, 0.09], size: 0.7, drift: 0 });
    }
    for (const { azimuth, r, size } of this.crystals) {
      const p = around(azimuth, r, 0.4 + size * 0.5);
      this.light.lamps.push({ at: [p.x, p.y, p.z], color: [0.1, 0.62, 0.6], reach: 1.8 + size * 1.6 });
      this.glimmers.push({ at: [p.x, p.y, p.z], color: [0.06, 0.26, 0.26], size: size * 2, drift: 0 });
    }
  }

  private platform(): void {
    const { stone, rnd } = this;
    const gap = 0.006;
    const seams = (_: Vector3, n: Vector3): number => (n.y < 0.3 ? 0.12 : 0.8);
    const shade = 0.62;
    for (const [r0, r1, count, depth] of [[0.62, 1.32, 9, 0], [1.44, 2.06, 15, 0.012], [2.08, 2.72, 20, 0.02]] as const) {
      for (let i = 0; i < count; i++) {
        const a0 = ((i + (r0 > 2 ? 0.5 : 0)) / count) * Math.PI * 2;
        const tone = shade * (0.8 + rnd() * 0.45);
        const paint = mossy([STONE[0] * tone, STONE[1] * tone, STONE[2] * tone], r0 > 2 ? 0.42 : 0.26);
        stone.add(ringSlab(r0 + gap, r1 - gap, a0 + gap / r0, a0 + (Math.PI * 2) / count - gap / r0, -0.12, -depth * rnd(), 4), new Matrix4(), { color: paint, flat: true, detail: 0.9, occlusion: seams });
      }
    }
    stone.add(new CylinderGeometry(0.6, 0.6, 0.12, 40), at(new Vector3(0, -0.06, 0)), { color: mossy([STONE[0] * shade, STONE[1] * shade, STONE[2] * shade], 0.2), flat: true, detail: 0.9 });
    // Gull og lysende steinlister. Mønsteret er likt fra begge sider, som et palindrom.
    const flatRing = (r: number, thick: number): TorusGeometry => new TorusGeometry(r, thick, 4, 72);
    const lying = (y: number): Matrix4 => at(new Vector3(0, y, 0), new Vector3(1, 1, 0.35), new Euler(-Math.PI / 2, 0, 0));
    for (const [r, t] of [[0.6, 0.022], [1.345, 0.018], [1.415, 0.018]] as const) stone.add(flatRing(r, t), lying(-0.002), { color: GOLD, gleam: 0.8, detail: 0.3 });
    stone.add(flatRing(1.38, 0.022), lying(-0.006), { color: INLAY, glow: true, wake: 1.3 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 360;
      const long = i % 2 === 0;
      stone.add(new OctahedronGeometry(1, 0), at(around(a, long ? 0.31 : 0.24, 0), new Vector3(0.045, 0.006, long ? 0.24 : 0.15), inward(a)), { color: GOLD, gleam: 0.8, flat: true, detail: 0.2 });
      stone.add(new OctahedronGeometry(1, 0), at(around(a + 22.5, 0.48, 0), new Vector3(0.022, 0.005, 0.05), inward(a + 22.5)), { color: INLAY, glow: true, wake: 1.3 });
    }
    stone.add(new CylinderGeometry(2.7, 3, 1.2, 40), at(new Vector3(0, -0.68, 0)), { color: DARK_STONE, detail: 0.8, repeat: [8, 0.6], occlusion: (_, n) => (n.y > 0.5 ? 0 : 0.35) });
    for (let i = 0; i < 24; i++) {
      if (rnd() < 0.12) continue;
      const a = (i / 24) * Math.PI * 2;
      const tone = 0.75 + rnd() * 0.4;
      stone.add(ringSlab(2.76, 3.3 + rnd() * 0.22, a + 0.006, a + Math.PI / 12 - 0.006, -0.75, -0.24 - rnd() * 0.05, 2), new Matrix4(),
        { color: mossy([STONE[0] * tone, STONE[1] * tone, STONE[2] * tone], 0.5), flat: true, detail: 1, occlusion: (p) => (Math.hypot(p.x, p.z) < 2.9 ? 0.4 : 0.9) });
    }
  }

  /** Broen og porten bak spilleren. Gir blikket et mål når en snur seg. */
  private causeway(): void {
    const { stone, rnd } = this;
    for (let row = 0; row < 8; row++) {
      const z = 2.95 + row * 0.6;
      const cut = (rnd() - 0.5) * 0.7;
      for (const [x0, x1] of [[-0.95, cut], [cut, 0.95]] as const) {
        const tone = 0.8 + rnd() * 0.4;
        stone.add(new BoxGeometry(x1 - x0 - 0.02, 0.2, 0.575), at(new Vector3((x0 + x1) / 2, -0.14 - rnd() * 0.02, z + 0.3), 1, new Euler((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.02)),
          { color: mossy([STONE[0] * tone, STONE[1] * tone, STONE[2] * tone], 0.36), flat: true, detail: 1 });
      }
    }
    stone.add(new BoxGeometry(1.7, 0.7, 5), at(new Vector3(0, -0.56, 5.3)), { color: DARK_STONE, flat: true, detail: 1, occlusion: () => 0.5 });
    for (const p of this.lanternPosts) {
      stone.add(new CylinderGeometry(0.09, 0.14, 1.1, 8), at(new Vector3(p.x, 0.25, p.z)), { color: mossy(STONE, 0.35), detail: 1, repeat: [1, 1] });
      stone.add(new CylinderGeometry(0.15, 0.12, 0.08, 8), at(new Vector3(p.x, 0.83, p.z)), { color: STONE, flat: true, detail: 0.8 });
      stone.add(new CylinderGeometry(0.075, 0.075, 0.2, 6), at(new Vector3(p.x, 0.97, p.z)), { color: LAMPLIGHT, glow: true, wake: 0.2 });
      stone.add(new ConeGeometry(0.17, 0.2, 8), at(new Vector3(p.x, 1.17, p.z)), { color: DARK_STONE, flat: true, detail: 0.8 });
    }
    for (let i = 0; i < 9; i++) {
      stone.add(new BoxGeometry(4.6 - i * 0.16, 0.24, 0.62), at(new Vector3(0, -0.1 + i * 0.2, 7.9 + i * 0.5)), { color: mossy(STONE, 0.34 + rnd() * 0.12), flat: true, detail: 1 });
    }
    // Tårnet i enden av trappen.
    const base = new Vector3(0, 1.4, 15.2);
    const tower = [[2.5, -3], [2.5, 0.3], [2.1, 0.5], [2, 5.4], [2.35, 5.7], [2.35, 6.1], [1.8, 6.3], [1.7, 9.2], [2.05, 9.5], [2.05, 9.9], [0.05, 14]] as const;
    stone.add(new LatheGeometry(tower.map(([r, y]) => new Vector2(r, y)), 12), at(base, 1, new Euler(0, rad(15), 0)), { color: mossy(STONE, 0.3), flat: true, detail: 1 });
    const window = (x: number, y: number, z: number, w: number, h: number): void => {
      stone.add(this.gothic(w * 1.5, h * 1.25), at(new Vector3(x, y - h * 0.08, z + 0.02), 1, new Euler(0, Math.PI, 0)), { color: DARK_STONE, detail: 0.6 });
      stone.add(this.gothic(w, h), at(new Vector3(x, y, z), 1, new Euler(0, Math.PI, 0)), { color: LAMPLIGHT, glow: true, wake: 0.15 });
    };
    window(0, 1.65, 13.08, 0.95, 2);
    window(0, 5.5, 13.08, 0.4, 1.05);
    window(0, 8.8, 13.36, 0.34, 0.95);
    for (const [y, size] of [[2.7, 3.4], [6, 1.6], [9.3, 1.5]] as const) this.glimmers.push({ at: [0, y, 12.9], color: [0.34, 0.19, 0.06], size, drift: 0 });
  }

  /** Spissbuet flate med bunnen i y = 0, vendt mot +z. */
  private gothic(width: number, height: number): BufferGeometry {
    const outline: [number, number][] = [[-0.5, 0], [0.5, 0], [0.5, 0.55], [0.4, 0.78], [0.2, 0.93], [0, 1], [-0.2, 0.93], [-0.4, 0.78], [-0.5, 0.55]];
    const g = new BufferGeometry();
    const n = outline.length;
    g.setAttribute('position', new BufferAttribute(new Float32Array(outline.flatMap(([x, y]) => [x * width, y * height, 0])), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(outline.flat()), 2));
    g.setIndex(Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
    g.computeVertexNormals();
    return g;
  }

  private court(): void {
    const { stone } = this;
    for (const { azimuth, top } of this.pillars) {
      const broken = top < PILLAR_TOP;
      const foot = around(azimuth, COURT);
      const profile: [number, number][] = [[0.85, -1], [0.85, -0.12], [0.8, -0.05], [0.66, -0.05], [0.66, 0.22], [0.58, 0.32], [0.46, 0.42], [0.41, 0.52]];
      for (let y = 1.6; y < top - 1; y += 1.15) profile.push([0.4, y - 0.03], [0.375, y], [0.4, y + 0.03]);
      if (broken) profile.push([0.39, top - 0.3], [0.33, top], [0, top - 0.1]);
      else profile.push([0.4, SPRING - 0.35], [0.47, SPRING - 0.25], [0.47, SPRING - 0.12], [0.6, SPRING], [0.6, SPRING + 0.12], [0.42, SPRING + 0.2], [0.42, top], [0.6, top + 0.1], [0.6, top + 0.4], [0, top + 0.45]);
      stone.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 14), at(foot, 1, inward(azimuth)),
        { color: mossy(STONE, 0.3), detail: 1, girth: 2, occlusion: (p) => 0.4 + 0.6 * smoothstep(WATER, 1.4, p.y) });
      // Lampenisje mot spilleren, som i speilbildet Sir kjenner fra webspillet.
      if (top < 4 || azimuth === 86) continue;
      const turn = inward(azimuth);
      stone.add(new BoxGeometry(0.42, 0.98, 0.16), at(around(azimuth, COURT - 0.42, 2.78), 1, turn), { color: DARK_STONE, flat: true, detail: 0.8 });
      stone.add(this.gothic(0.2, 0.66), at(around(azimuth, COURT - 0.51, 2.44), 1, turn), { color: LAMPLIGHT, glow: true, wake: 0.2 });
    }
    const span = (a: number, b: number, from: number, to: number): void => this.arch(around(a, COURT), around(b, COURT), from, to);
    // Tallene er hvor mye av buen som står igjen, fra venstre og høyre søyle.
    span(-62, -38, 1, 1);
    span(-86, -62, 1, 1);
    span(-112, -86, 1, 1);
    span(-138, -112, 0, 0.36);
    span(163, -163, 1, 1);
    span(138, 163, 1, 1);
    span(112, 138, 1, 1);
    span(86, 112, 0, 0.42);
    span(38, 62, 1, 1);
    span(62, 86, 0.38, 0);
  }

  /** Mur med spissbue mellom to søyler. Brukne buer ender i en tagget kant. */
  private arch(a: Vector3, b: Vector3, left: number, right: number): void {
    const length = a.distanceTo(b);
    const along = b.clone().sub(a).normalize();
    const out = new Vector3(-along.z, 0, along.x);
    const whole = left === 1;
    const [t0, t1] = whole ? [0, 1] : left > 0 ? [0, left] : [1 - right, 1];
    const rise = Math.min(2.1, length * 0.62);
    const under = (t: number): number => {
      const s = Math.min(t, 1 - t) * 2;
      const clear = 0.42 / (length / 2);
      return s < clear ? SPRING : SPRING + rise * Math.sqrt(1 - (1 - (s - clear) / (1 - clear)) ** 1.9);
    };
    const over = (t: number): number => {
      const edge = whole ? 0 : left > 0 ? t / left : (1 - t) / right;
      return Math.max(under(t) + 0.12, PILLAR_TOP + 0.05 - (whole ? 0 : 1.9 * edge ** 2 + (noise(t * 19, a.x, 3) - 0.5) * 0.8 * edge));
    };
    const steps = whole ? 20 : 9;
    // Rundt tverrsnittet: innside, overkant, utside, underkant.
    const g = grid(steps, 4, (u, v) => {
      const t = lerp(t0, t1, u);
      const k = Math.round(v * 4) % 4;
      const y = k === 0 || k === 3 ? under(t) : over(t);
      const side = k === 0 || k === 1 ? 0.24 : -0.24;
      return a.clone().addScaledVector(along, t * length).addScaledVector(out, side).setY(y);
    });
    this.stone.add(g, new Matrix4(), { color: mossy(STONE, 0.3), flat: true, detail: 1 });
    if (!whole) return;
    const centre = a.clone().lerp(b, 0.5);
    const yaw = Math.atan2(-along.z, along.x);
    this.stone.add(new BoxGeometry(length, 0.22, 0.75), at(centre.clone().setY(PILLAR_TOP + 0.16), 1, new Euler(0, yaw, 0)), { color: mossy(STONE, 0.4), flat: true, detail: 1 });
    this.stone.add(new BoxGeometry(length, 0.14, 0.95), at(centre.setY(PILLAR_TOP + 0.34), 1, new Euler(0, yaw, 0)), { color: mossy(STONE, 0.5), flat: true, detail: 1 });
  }

  /** Ribbene samler seg i en steinring rett over spilleren, åpen mot stjernene. */
  private oculus(): void {
    const { stone } = this;
    const rib = (azimuth: number, from: number, to: number): void => {
      const point = (t: number): Vector3 => {
        const a = (t * Math.PI) / 2;
        return around(azimuth, lerp(OCULUS.radius + 0.1, COURT, Math.cos(a)), lerp(PILLAR_TOP + 0.4, OCULUS.y, Math.sin(a)));
      };
      const side = around(azimuth + 90, 1);
      const g = grid(12, 4, (u, v) => {
        const t = lerp(from, to, u);
        const k = Math.round(v * 4) % 4;
        const ragged = 1 - 0.45 * smoothstep(0.75, 1, to < 1 ? u : 0);
        return point(t).addScaledVector(side, (k === 0 || k === 1 ? -0.16 : 0.16) * ragged).add(new Vector3(0, (k === 0 || k === 3 ? -0.2 : 0.2) * ragged, 0));
      });
      stone.add(g, new Matrix4(), { color: mossy(STONE, 0.3), flat: true, detail: 1 });
    };
    for (const azimuth of [-112, -62, 62, 112, 163, -163]) rib(azimuth, 0, 1);
    rib(-38, 0, 0.44);
    rib(38, 0, 0.3);
    const profile = [[-0.28, -0.22], [-0.2, 0.26], [0.3, 0.2], [0.24, -0.3]] as const;
    const g = grid(36, 4, (u, v) => {
      const [dr, dy] = profile[Math.round(v * 4) % 4] ?? profile[0];
      return around(u * 360, OCULUS.radius + dr, OCULUS.y + dy);
    });
    stone.add(g, new Matrix4(), { color: mossy(STONE, 0.3), flat: true, detail: 1 });
    stone.add(new TorusGeometry(OCULUS.radius - 0.3, 0.05, 5, 48), at(new Vector3(0, OCULUS.y - 0.16, 0), 1, new Euler(Math.PI / 2, 0, 0)), { color: GOLD, gleam: 0.8, detail: 0.3 });
  }

  private portal(): void {
    const { stone } = this;
    const { x, y, z, inner, outer } = PORTAL;
    const centre = new Vector3(x, y, z);
    const profile = [[inner, -0.2], [outer - 0.02, -0.2], [outer, 0.04], [outer - 0.02, 0.17], [outer - 0.1, 0.17], [outer - 0.15, 0.06], [inner + 0.15, 0.06], [inner + 0.12, 0.17], [inner + 0.05, 0.19], [inner, 0.1], [inner, -0.2]] as const;
    const facing = at(centre, 1, new Euler(Math.PI / 2, 0, 0));
    stone.add(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 72), facing, {
      color: (p) => { const r = Math.hypot(p.x - x, p.y - y); return r > inner + 0.13 && r < outer - 0.13 ? JADE : GOLD; }, detail: 0.5, gleam: 0.8, repeat: [12, 1],
    });
    // To speilvendte bølger flettes rundt ringen.
    for (const sign of [-1, 1]) {
      const curve = new CatmullRomCurve3(Array.from({ length: 96 }, (_, i) => {
        const a = (i / 96) * Math.PI * 2;
        const r = (inner + outer) / 2 + sign * 0.15 * Math.sin(a * 12);
        return new Vector3(x + Math.sin(a) * r, y + Math.cos(a) * r, z + 0.075);
      }), true);
      stone.add(new TubeGeometry(curve, 192, 0.014, 3, true), new Matrix4(), { color: GOLD, gleam: 0.8, detail: 0.2 });
    }
    stone.add(new TorusGeometry(inner - 0.01, 0.028, 4, 72), at(centre.clone().setZ(z + 0.12)), { color: [0.32, 0.78, 0.76], glow: true, wake: 0.6 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const middle = new Vector3(x + Math.sin(a) * (outer - 0.24), y + Math.cos(a) * (outer - 0.24), z + 0.16);
      const long = i % 2 === 0 ? 0.62 : 0.5;
      const turned = new Euler(0, 0, -a);
      stone.add(new OctahedronGeometry(1, 0), at(middle.clone().add(new Vector3(Math.sin(a) * 0.1, Math.cos(a) * 0.1, -0.06)), new Vector3(0.23, long, 0.11), turned), { color: GOLD, gleam: 0.8, flat: true, detail: 0.3 });
      stone.add(new OctahedronGeometry(1, 0), at(middle, new Vector3(0.12, long * 0.52, 0.12), turned), { color: (_, n) => mix([0.12, 0.42, 0.44], [0.62, 0.95, 0.9], n.y * 0.5 + 0.5), glow: true, wake: 0.4, flat: true });
      for (const side of [-1, 1]) {
        const crescent = new TorusGeometry(0.33, 0.035, 5, 14, Math.PI * 0.8);
        stone.add(crescent, at(middle, 1, new Euler(0, 0, -a + (side > 0 ? -Math.PI * 0.4 : Math.PI * 0.6))), { color: GOLD, gleam: 0.8, detail: 0.2 });
      }
    }
  }

  private rock(p: Vector3, size: Vector3, detail: number, moss: number, facing?: number): void {
    const seed = this.rnd() * 50;
    const g = new IcosahedronGeometry(1, detail);
    const pos = g.getAttribute('position');
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const bulk = 0.68 + 0.62 * fbm(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3, 3);
      // Lag på lag, som skifer.
      const layer = 1 + 0.07 * Math.sin((v.y + v.x * 0.2) * 11 + seed);
      pos.setXYZ(i, v.x * bulk * layer, v.y * bulk, v.z * bulk * layer);
    }
    this.stone.add(g, at(p, size, facing === undefined ? new Euler(0, seed, 0) : inward(facing)), { color: mossy(DARK_STONE, moss), flat: true, detail: 1, occlusion: (q) => 0.55 + 0.45 * smoothstep(p.y - size.y * 0.3, p.y + size.y * 0.6, q.y) });
  }

  private shores(): void {
    const { stone, rnd } = this;
    for (const { azimuth } of this.pillars) for (let i = 0; i < 3; i++) {
      const s = 0.45 + rnd() * 0.5;
      this.rock(around(azimuth + (rnd() - 0.5) * 15, COURT + (rnd() - 0.25) * 1.5, WATER + 0.02), new Vector3(s * 1.3, s * 0.75, s), 1, 0.52);
    }
    for (const { azimuth, r, top, width } of this.falls) {
      const tall = top - WATER;
      const back = r + 2.3;
      this.rock(around(azimuth, back, WATER + tall * 0.3), new Vector3(width * 2.1, tall * 0.92, 1.9), 2, 0.46, azimuth);
      for (const side of [-1, 1]) {
        const turn = (side * width * 1.35 * 180) / Math.PI / r;
        this.rock(around(azimuth + turn * 1.12, r + 0.9, WATER + tall * 0.2), new Vector3(width * 0.95, tall * 0.72, 1.3), 2, 0.5, azimuth);
        this.rock(around(azimuth + turn * 1.9, r - 0.2, WATER + tall * 0.05), new Vector3(width * 1.3, tall * 0.42, 1.4), 2, 0.55, azimuth);
      }
      this.rock(around(azimuth, r + 1.45, WATER + tall * 0.42), new Vector3(width * 0.85, tall * 0.56, 1), 2, 0.4, azimuth);
      const tilt = inward(azimuth);
      const sheet = grid(6, 8, (u, v) => new Vector3((u - 0.5) * width * (1.15 - v * 0.25), v * tall, -0.9 * v ** 5 + 0.1 * Math.sin(u * Math.PI)), [width * 0.9, tall * 0.22]);
      stone.add(sheet, at(around(azimuth, r - 0.2, WATER), 1, tilt), { color: (p) => {
        const spray = mix(FALLS, [0.66, 0.86, 0.88], smoothstep(1.2, 0, p.y - WATER) * 0.7);
        const side = around(azimuth + 90, 1);
        return mix(spray, [0.1, 0.22, 0.26], smoothstep(0.25, 0.55, Math.abs(p.x * side.x + p.z * side.z) / width));
      }, glow: true, wake: 0.18, detail: 0.85, flow: true });
      const mist = around(azimuth, r - 0.7, WATER + 0.25);
      this.glimmers.push({ at: [mist.x, mist.y, mist.z], color: [0.1, 0.19, 0.2], size: width * 2.4, drift: 0 });
    }
    for (const { azimuth, r, size } of this.crystals) {
      const foot = around(azimuth, r, WATER + 0.1);
      this.rock(foot, new Vector3(size * 0.95, 0.5, size * 0.8), 1, 0.45);
      for (let i = 0; i < 6; i++) {
        const lean = i === 0 ? 0 : 0.25 + rnd() * 0.45;
        const h = size * (i === 0 ? 1 : 0.35 + rnd() * 0.35);
        const spin = i * 1.25 + rnd();
        const g = new CylinderGeometry(h * 0.13, h * 0.1, h * 0.75, 6).translate(0, h * 0.375, 0);
        const tip = new ConeGeometry(h * 0.13, h * 0.3, 6).translate(0, h * 0.9, 0);
        const m = at(foot.clone().add(new Vector3(Math.cos(spin) * size * 0.16 * Math.sign(i), 0.28, Math.sin(spin) * size * 0.16 * Math.sign(i))), 1, new Euler(Math.sin(spin) * lean, 0, -Math.cos(spin) * lean));
        for (const part of [g, tip]) stone.add(part, m, { color: (p, n) => mix([0.06, 0.3, 0.34], CRYSTAL, 0.5 + 0.35 * n.y + 0.3 * n.x * Math.sign(-p.x) + 0.2 * n.z), glow: true, wake: 0.45, flat: true, detail: 0.12 });
      }
    }
    // Løse steinblokker i vannet mellom plattformen og søylene.
    for (let i = 0; i < 20; i++) {
      const azimuth = 32 + rnd() * 130;
      const s = 0.14 + rnd() * 0.26;
      stone.add(new BoxGeometry(1.5, 0.8, 1), at(around(i % 2 === 0 ? azimuth : -azimuth, 4.4 + rnd() * 2.3, WATER + 0.02), s, new Euler(rnd() - 0.5, rnd() * 6, rnd() - 0.5)), { color: mossy(STONE, 0.45), flat: true, detail: 1 });
    }
  }

  /** Landet rundt: åser helt inntil søylene bak og på sidene, åpen sjø mot portalen, og fjell i lag bakerst. */
  private land(): void {
    const { stone } = this;
    const open = (azimuth: number): number => smoothstep(21, 52, Math.abs(azimuth));
    const terrain = grid(120, 15, (u, v) => {
      const azimuth = u * 360 - 180;
      const r = lerp(9.8, 66, v ** 1.7);
      const p = around(azimuth, r);
      const ridge = 1 - Math.abs(2 * fbm(p.x * 0.055 + 9, p.z * 0.055, 2, 4) - 1);
      const rise = smoothstep(11, 40, r) * (4 + 17 * ridge ** 2) + smoothstep(10, 15, r) * 2.4 * fbm(p.x * 0.35, p.z * 0.35, 5, 3);
      // Under hver foss er det vann, ikke land.
      const pool = Math.max(...this.falls.map((f) => smoothstep((f.width * 150) / f.r, (f.width * 95) / f.r, Math.abs(azimuth - f.azimuth)) * smoothstep(f.r + 2.4, f.r + 0.6, r)));
      return p.setY(-1.5 + open(azimuth) * (1 - pool) * (rise + 0.9));
    }, [48, 22]);
    stone.add(terrain, new Matrix4(), { color: mossy(DARK_STONE, 0.38), flat: true, detail: 0.6 });
    for (const [layer, r, low, high, rough] of [[0, 76, 6, 17, 0.085], [1, 100, 11, 27, 0.06], [2, 132, 15, 42, 0.045]] as const) {
      const g = grid(168, 4, (u, v) => {
        const azimuth = u * 360;
        const a = rad(azimuth);
        // Støyen leses på en sirkel, så fjellkjeden møter seg selv uten skjøt.
        const [cx, cz] = [Math.cos(a) * r * rough, Math.sin(a) * r * rough];
        const ridge = (1 - Math.abs(2 * fbm(cx + 40, cz + layer * 9, layer, 4) - 1)) ** 2.4;
        const front = 1 - 0.55 * smoothstep(40, 8, Math.abs(((azimuth + 180) % 360) - 180));
        const crag = (noise(cx * 5 + 3, cz * 5, v * 4) - 0.5) * r * 0.13 * (v > 0 && v < 1 ? 1 : 0);
        return around(azimuth, r + v * 9 + crag, lerp(-3, (low + (high - low) * ridge) * front, v ** 0.85));
      });
      stone.add(g, new Matrix4(), { color: DARK_STONE, flat: true, detail: 0.15 });
    }
  }

  private islands(): void {
    const { stone, rnd } = this;
    for (const [azimuth, r, y, size, castle] of [[-20, 46, 13, 4.2, true], [23, 54, 17, 5, true], [-47, 60, 25, 5, false], [58, 44, 21, 4.4, true], [140, 52, 25, 5, true], [-118, 48, 22, 5, true], [-160, 60, 30, 4, false]] as const) {
      const centre = around(azimuth, r, y);
      const g = new IcosahedronGeometry(1, 2);
      const pos = g.getAttribute('position');
      const v = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const rough = 0.7 + 0.6 * fbm(v.x * 2 + azimuth, v.y * 2, v.z * 2, 3);
        if (v.y < 0) pos.setXYZ(i, v.x * rough * (1 + v.y * 0.55), v.y * 1.75 * rough, v.z * rough * (1 + v.y * 0.55));
        else pos.setXYZ(i, v.x * rough, v.y * 0.24 * rough, v.z * rough);
      }
      stone.add(g, at(centre, size), { color: mossy(DARK_STONE, 0.42), flat: true, detail: 0.12 });
      if (!castle) continue;
      for (let i = 0; i < 6; i++) {
        const tall = size * (i === 0 ? 1.25 : 0.45 + rnd() * 0.45);
        const wide = size * (i === 0 ? 0.13 : 0.08 + rnd() * 0.04);
        const foot = centre.clone().add(new Vector3(i === 0 ? 0 : Math.cos(i * 1.26) * size * 0.34, size * 0.08, i === 0 ? 0 : Math.sin(i * 1.26) * size * 0.34));
        stone.add(new CylinderGeometry(wide * 0.85, wide, tall, 6), at(foot.clone().setY(foot.y + tall / 2)), { color: DARK_STONE, flat: true, detail: 0.3 });
        stone.add(new ConeGeometry(wide * 1.25, tall * 0.55, 6), at(foot.clone().setY(foot.y + tall * 1.27)), { color: DARK_STONE, flat: true, detail: 0.2 });
        const light = foot.clone().setY(foot.y + tall * (0.55 + rnd() * 0.3));
        const toward = light.clone().setY(0).normalize().multiplyScalar(-wide * 1.05);
        stone.add(new PlaneGeometry(wide * 0.4, wide * 0.9), at(light.add(toward), 1, inward(azimuth)), { color: [0.86, 0.68, 0.36], glow: true });
      }
    }
  }

  private leafSpray(p: Vector3, normal: Vector3, size: number, tint: number, color: Rgb = LEAF): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 0.36, 0.45, 0.06, 0, 1, 0, -0.36, 0.45, 0.06]), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(8), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), this.rnd() * Math.PI * 2));
    this.leaves.add(g, new Matrix4().compose(p, turn, new Vector3(size, size, size)), { color: [color[0] * tint, color[1] * tint, color[2] * tint], leaf: true });
  }

  private vine(top: Vector3, length: number): void {
    const { rnd } = this;
    const bend = rnd() * 6;
    const count = Math.max(4, Math.round(length / 0.11));
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const p = top.clone().add(new Vector3(Math.sin(bend + t * 4) * 0.06, -t * length, Math.cos(bend + t * 3) * 0.06));
      const a = rnd() * Math.PI * 2;
      this.leafSpray(p, new Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize(), lerp(0.17, 0.08, t), 0.65 + rnd() * 0.7);
    }
  }

  private fern(p: Vector3, size: number): void {
    const { rnd } = this;
    const fronds = 8;
    for (let k = 0; k < fronds; k++) {
      const a = (k / fronds) * Math.PI * 2 + rnd() * 0.5;
      const reach = size * (0.75 + rnd() * 0.45);
      const lift = 0.75 + rnd() * 0.35;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      // Tagget omriss i stedet for tusen småblader.
      const steps = 7;
      const pos: number[] = [];
      const index: number[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const [out, y] = [reach * t, reach * (lift * t - 0.85 * t * t)];
        const wide = reach * 0.19 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12));
        pos.push(dx * out, y, dz * out);
        const back = out + reach * 0.07;
        pos.push(dx * back - dz * wide, y - wide * 0.3, dz * back + dx * wide, dx * back + dz * wide, y - wide * 0.3, dz * back - dx * wide);
        if (i < steps) index.push(i * 3, i * 3 + 1, i * 3 + 3, i * 3, i * 3 + 3, i * 3 + 2);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      g.setIndex(index);
      g.computeVertexNormals();
      const tint = 0.6 + rnd() * 0.6;
      this.leaves.add(g, at(p), { color: (q) => { const c = tint * (0.55 + 0.6 * smoothstep(0, size * 0.5, q.y - p.y)); return [FERN[0] * c, FERN[1] * c, FERN[2] * c]; }, leaf: true });
    }
  }

  private tree(foot: Vector3, height: number, lean: number): void {
    const { rnd, stone } = this;
    const branch = (points: readonly Vector3[], radius: number): Vector3 => {
      const curve = new CatmullRomCurve3([...points]);
      const g = new TubeGeometry(curve, 10, 1, 7);
      const pos = g.getAttribute('position');
      const v = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        const t = Math.floor(i / 8) / 10;
        const c = curve.getPointAt(Math.min(1, t));
        v.fromBufferAttribute(pos, i).sub(c).multiplyScalar(radius * lerp(1, 0.35, t) * (1 + 0.7 * (1 - Math.min(1, t * 5)))).add(c);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      stone.add(g, new Matrix4(), { color: BARK, detail: 1, repeat: [3, 1] });
      return points[points.length - 1] ?? foot;
    };
    const p = (x: number, y: number, z: number): Vector3 => foot.clone().add(new Vector3(x * lean, y, z).multiplyScalar(height));
    branch([p(0, -0.1, 0), p(0.1, 0.18, 0.04), p(-0.02, 0.4, 0), p(0.12, 0.62, -0.05)], height * 0.075);
    const crowns = [
      branch([p(0.02, 0.36, 0), p(-0.2, 0.5, 0.06), p(-0.42, 0.56, 0.1)], height * 0.04), branch([p(0.02, 0.45, 0), p(0.24, 0.56, 0.1), p(0.46, 0.6, 0.12)], height * 0.04),
      p(0.12, 0.72, -0.05), branch([p(0.02, 0.4, 0), p(0, 0.52, -0.2), p(-0.12, 0.62, -0.36)], height * 0.035), p(-0.16, 0.7, 0.05),
    ];
    for (const crown of crowns) {
      const r = height * (0.19 + rnd() * 0.06);
      // Mørk kjerne, så himmelen ikke skinner gjennom kronen.
      stone.add(new IcosahedronGeometry(1, 1), at(crown, new Vector3(r * 0.78, r * 0.42, r * 0.78)), { color: [0.018, 0.045, 0.02], flat: true, detail: 0.6 });
      for (let i = 0; i < 170; i++) {
        const y = 1 - (2 * (i + 0.5)) / 170;
        const a = i * 2.399963;
        const ring = Math.sqrt(1 - y * y);
        const n = new Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
        const q = crown.clone().add(new Vector3(n.x * r, n.y * r * 0.58, n.z * r).multiplyScalar(0.85 + rnd() * 0.3));
        this.leafSpray(q, n.add(new Vector3(rnd() - 0.5, 0.5, rnd() - 0.5)).normalize(), height * 0.05 * (0.7 + rnd() * 0.6), (0.45 + 0.55 * (y * 0.5 + 0.5)) * (0.8 + rnd() * 0.5));
      }
    }
  }

  private greenery(): void {
    const { rnd } = this;
    this.rock(around(56, 9.7, WATER), new Vector3(1.9, 0.75, 1.5), 2, 0.6);
    this.tree(around(56, 9.7, 0.05), 4.6, -1);
    this.rock(around(-150, 11.4, WATER), new Vector3(1.8, 0.9, 1.6), 2, 0.6);
    this.tree(around(-150, 11.2, 0.2), 4.2, 1);
    this.rock(around(-101, 10.4, WATER), new Vector3(1.8, 0.7, 1.5), 2, 0.6);
    this.tree(around(-103, 10.6, 0.05), 4.4, 1);
    for (const [a, b] of [[-62, -38], [-86, -62], [-112, -86], [138, 163], [112, 138], [38, 62], [163, 197]] as const) {
      const [from, to] = [around(a, COURT - 0.3), around(b, COURT - 0.3)];
      for (let i = 0; i < 9; i++) {
        const t = 0.03 + rnd() * 0.94;
        // Lengst ved søylene, så buene forblir åpne.
        const length = 0.5 + 2.4 * Math.abs(t - 0.5) ** 1.2 * 2 * rnd() + rnd() * 0.4;
        this.vine(from.clone().lerp(to, t).setY(PILLAR_TOP + 0.38), length);
      }
    }
    for (let i = 0; i < 16; i++) this.vine(around(i * 22.5 + rnd() * 14, OCULUS.radius - 0.25 + rnd() * 0.4, OCULUS.y - 0.2), 0.4 + rnd() * 1.5);
    for (const { azimuth } of this.pillars) for (let i = 0; i < 2; i++) this.fern(around(azimuth + (rnd() - 0.5) * 12, COURT - 0.75 + (rnd() - 0.5) * 0.5, -0.08), 0.5 + rnd() * 0.35);
    for (const { azimuth, r, width } of this.falls) for (const side of [-1, 1]) this.fern(around(azimuth + ((side * width * 2) / r) * 57, r - 0.9, 0.35), 0.7 + rnd() * 0.4);
    // Kanten av plattformen, aldri foran spilleren.
    for (const azimuth of [-152, -128, -97, -76, 79, 104, 131, 155]) this.fern(around(azimuth, 2.98 + rnd() * 0.15, -0.26), 0.26 + rnd() * 0.16);
    for (let i = 0; i < 34; i++) {
      const azimuth = (i % 2 === 0 ? 1 : -1) * (14 + rnd() * 150);
      const p = around(azimuth, 3.75 + rnd() * 2.6, WATER + 0.012);
      if (Math.abs(p.x) < 1.2 && p.z > 0) continue;
      const size = 0.1 + rnd() * 0.15;
      this.leaves.add(new CylinderGeometry(size, size, 0.008, 11, 1, false, rnd() * 6, 5.7), at(p), { color: [0.05, 0.15 + rnd() * 0.05, 0.075], leaf: true });
      if (i % 5 !== 0) continue;
      for (let k = 0; k < 14; k++) {
        const a = k * 2.4;
        const open = k < 8 ? 0.95 : 0.45;
        this.leafSpray(p.clone().setY(p.y + 0.02), new Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(), size * 0.7 * open, 1, [0.55, 0.42, 0.5]);
      }
    }
  }

  private fireflies(): void {
    const { rnd } = this;
    for (let i = 0; i < 64; i++) {
      // Utenfor plattformen, så ingen av dem kommer mellom spilleren og bordet.
      const azimuth = 24 + rnd() * 156;
      const p = around(i % 2 === 0 ? azimuth : -azimuth, 3.9 + rnd() * 6, 0.1 + rnd() ** 1.5 * 3.4);
      this.glimmers.push({ at: [p.x, p.y, p.z], color: i % 4 === 0 ? [0.35, 0.95, 0.85] : [1, 0.74, 0.3], size: 0.07 + rnd() * 0.07, drift: 0.25 + rnd() * 0.3 });
    }
  }
}

export const buildScenery = (): Scenery => new Composer().build();
