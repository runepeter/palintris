import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, PointsMaterial, type Vector3 } from 'three';
import { SCALE } from './arc';
import { sparkTexture } from './textures';

const COUNT = 320;
const LIFE = 1.1;
const GRAVITY = 0.9;
const GOLDEN_ANGLE = 2.399963;

/** Gnister fra nye par. Én fast buffer og ett tegnekall, så feiringen ikke koster bildetid på Quest 2. */
export class Sparks {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly position = new Float32Array(COUNT * 3);
  private readonly velocity = new Float32Array(COUNT * 3);
  private readonly tint = new Float32Array(COUNT * 3);
  private readonly shown = new Float32Array(COUNT * 3);
  private readonly age = new Float32Array(COUNT).fill(LIFE);
  private next = 0;

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new BufferAttribute(this.shown, 3));
    // Punktstørrelse følger ikke skaleringen av bordet.
    this.points = new Points(geometry, new PointsMaterial({ map: sparkTexture(), size: 0.024 * SCALE, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  burst(at: Vector3, color: number, amount: number): void {
    const c = new Color(color);
    for (let k = 0; k < amount; k++) {
      const i = this.next;
      this.next = (this.next + 1) % COUNT;
      const angle = k * GOLDEN_ANGLE;
      const speed = 0.15 + 0.35 * ((k * 0.618) % 1);
      this.position.set([at.x, at.y, at.z], i * 3);
      this.velocity.set([Math.cos(angle) * speed, Math.sin(angle) * speed * 0.7 + 0.3, 0.12 * Math.sin(k)], i * 3);
      this.tint.set([c.r, c.g, c.b], i * 3);
      this.age[i] = 0;
    }
  }

  update(dt: number): void {
    let alive = false;
    for (let i = 0; i < COUNT; i++) {
      const age = Math.min(LIFE, (this.age[i] ?? LIFE) + dt);
      this.age[i] = age;
      const fade = 1 - age / LIFE;
      alive ||= fade > 0;
      const y = i * 3 + 1;
      this.velocity[y] = (this.velocity[y] ?? 0) - GRAVITY * dt;
      for (let axis = i * 3; axis < i * 3 + 3; axis++) {
        this.position[axis] = (this.position[axis] ?? 0) + (this.velocity[axis] ?? 0) * dt;
        this.shown[axis] = (this.tint[axis] ?? 0) * fade;
      }
    }
    this.points.visible = alive;
    if (!alive) return;
    this.points.geometry.getAttribute('position').needsUpdate = true;
    this.points.geometry.getAttribute('color').needsUpdate = true;
  }
}
