import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import type { Light } from './light';
import { rgb, type Rgb } from './noise';

export interface Paint {
  /** Fargen i lineært fargerom, fast eller etter sted og retning. */
  readonly color: Rgb | ((p: Vector3, n: Vector3) => Rgb);
  /** Lyser av seg selv: `color` brukes rett på skjermen uten lys og tåke. */
  readonly glow?: boolean;
  /** Ekstra lys fra selvlysende flater når portalen våkner. */
  readonly wake?: number;
  /** Hvor mye av steinmønsteret som vises, 0–1. */
  readonly detail?: number;
  /** Rennende vann: mønsteret glir nedover. */
  readonly flow?: boolean;
  readonly leaf?: boolean;
  /** Fasetter i stedet for runde overganger. Mønsteret legges da etter flaten. */
  readonly flat?: boolean;
  /** Gjentakelser av mønsteret når geometriens egne koordinater brukes. */
  readonly repeat?: readonly [number, number];
  /** Mønsteret følger høyden i meter, med så mange gjentakelser rundt. For søyler. */
  readonly girth?: number;
  readonly occlusion?: (p: Vector3, n: Vector3) => number;
  /** Metallglans: eget varmt skinn, så gullet ikke blir grønt i portallyset. */
  readonly gleam?: number;
}

const TEXTURE_PER_METER = 0.6;
const byte = (x: number): number => Math.round(Math.min(1, Math.max(0, x)) * 255);

/** Samler alt i én buffer, så hele verdenen koster ett tegnekall. */
export class Builder {
  private readonly position: number[] = [];
  private readonly uv: number[] = [];
  private readonly night: number[] = [];
  private readonly wake: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly light: Light) {}

  get triangles(): number {
    return this.index.length / 3;
  }

  add(source: BufferGeometry, matrix: Matrix4, paint: Paint): void {
    const flat = paint.flat === true;
    const g = flat && source.index !== null ? source.toNonIndexed() : source.clone();
    g.applyMatrix4(matrix);
    if (flat) g.computeVertexNormals();
    const [pos, nor, uv] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv')];
    const base = this.position.length / 3;
    const [p, n] = [new Vector3(), new Vector3()];
    const [ru, rv] = paint.repeat ?? [1, 1];
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      n.fromBufferAttribute(nor, i);
      const color = typeof paint.color === 'function' ? paint.color(p, n) : paint.color;
      const lit = paint.glow === true
        ? { night: color, wake: rgb((c) => color[c] * (paint.wake ?? 0)) }
        : this.light.shade(p, n, color, paint.leaf === true, paint.occlusion?.(p, n) ?? 1, paint.gleam);
      this.position.push(p.x, p.y, p.z);
      this.night.push(...lit.night.map(byte), byte(paint.detail ?? 0));
      this.wake.push(...lit.wake.map(byte), paint.flow === true ? 255 : 0);
      if (flat) {
        const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
        const [s, t] = ay >= ax && ay >= az ? [p.x, p.z] : ax >= az ? [p.z, p.y] : [p.x, p.y];
        this.uv.push(s * TEXTURE_PER_METER, t * TEXTURE_PER_METER);
      } else if (paint.girth !== undefined) this.uv.push((uv?.getX(i) ?? 0) * paint.girth, p.y * TEXTURE_PER_METER);
      else this.uv.push((uv?.getX(i) ?? 0) * ru, (uv?.getY(i) ?? 0) * rv);
    }
    if (g.index === null) for (let i = 0; i < pos.count; i++) this.index.push(base + i);
    else for (let i = 0; i < g.index.count; i++) this.index.push(base + g.index.getX(i));
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('night', new BufferAttribute(new Uint8Array(this.night), 4, true));
    g.setAttribute('wake', new BufferAttribute(new Uint8Array(this.wake), 4, true));
    g.setIndex(new BufferAttribute(new Uint32Array(this.index), 1));
    return g;
  }
}
