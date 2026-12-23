/** Fysikk for hvordan steinene ser ut. Treff og regler bruker plassene i buen, aldri disse posisjonene. */

export interface Target {
  readonly along: number;
  readonly y: number;
  readonly depth: number;
  readonly size: number;
  readonly held: boolean;
}

/** Lavere enn ekte tyngde: små steiner som faller i ekte fart, rekker man ikke å se. */
const GRAVITY = 4;
const BOUNCE = 0.35;
/** Saktere enn dette mot hyllen, og steinen blir liggende. */
const REST_SPEED = 0.08;
const MAX_SPEED = 2.5;
const STEP = 1 / 120;
const ARRIVED = 0.02;
/** Et kast skal merkes, men ikke sende steinen gjennom naboene. */
const THROW = 0.6;

const clamp = (v: number, limit: number): number => Math.max(-limit, Math.min(limit, v));

class Spring {
  value = 0;
  velocity = 0;

  set(value: number): void {
    this.value = value;
    this.velocity = 0;
  }

  /** `stiffness` er egenfrekvens i rad/s. `damping` under 1 gir etterslingring. */
  step(target: number, stiffness: number, damping: number, dt: number): void {
    this.velocity += ((target - this.value) * stiffness * stiffness - 2 * damping * stiffness * this.velocity) * dt;
    this.value += this.velocity * dt;
  }
}

export class StoneBody {
  private readonly x = new Spring();
  private readonly h = new Spring();
  private readonly z = new Spring();
  private readonly rollSpring = new Spring();
  private readonly pitchSpring = new Spring();
  private readonly yawSpring = new Spring();
  private readonly squashSpring = new Spring();
  private readonly sizeSpring = new Spring();
  private flying = false;
  private held = false;
  private wait = 0;

  /** Sendt av gårde, men ikke landet ennå. */
  get moving(): boolean { return this.flying; }
  get along(): number { return this.x.value; }
  get y(): number { return this.h.value; }
  get depth(): number { return this.z.value; }
  get roll(): number { return this.rollSpring.value; }
  get pitch(): number { return this.pitchSpring.value; }
  get yaw(): number { return this.yawSpring.value; }
  /** Positiv er sammentrykt. */
  get squash(): number { return this.squashSpring.value; }
  get size(): number { return this.sizeSpring.value; }

  snap({ along, y, depth, size }: Target): void {
    this.x.set(along);
    this.h.set(y);
    this.z.set(depth);
    this.sizeSpring.set(size);
    for (const s of [this.rollSpring, this.pitchSpring, this.yawSpring, this.squashSpring]) s.set(0);
    this.flying = false;
    this.held = false;
    this.wait = 0;
  }

  /** Nye steiner faller ned på hyllen, én etter én. */
  drop(height: number, wait: number): void {
    this.h.set(height);
    this.sizeSpring.set(0);
    this.wait = wait;
  }

  /** Sender steinen mot en ny plass. Mot høyre går foran, mot venstre bak, så ingen går gjennom hverandre. */
  launch(travel: number, height = 1): void {
    const far = Math.abs(travel);
    this.flying = true;
    if (far < ARRIVED) return;
    this.z.velocity -= Math.sign(travel) * Math.min(1.1, far * 8);
    if (far > 0.2) this.hop(Math.min(0.18, far * 0.4) * height);
  }

  hop(height: number): void {
    this.h.velocity = Math.max(this.h.velocity, Math.sqrt(2 * GRAVITY * height));
  }

  flip(direction: number): void {
    this.yawSpring.value -= direction * 2 * Math.PI;
  }

  /** Dytt fra en nabo som lander. `strength` 1 er rett ved siden av. */
  nudge(strength: number): void {
    this.x.velocity += strength * 0.3;
    this.rollSpring.velocity -= strength * 2.5;
  }

  shake(): void {
    this.x.velocity += 0.35;
    this.rollSpring.velocity += 6;
  }

  /** Sann i det bildet der en stein som ble sendt av gårde, lander. */
  step(target: Target, dt: number): boolean {
    if (target.held) {
      this.wait = 0;
      this.flying = false;
    } else if (this.held) {
      for (const s of [this.x, this.h, this.z]) s.velocity = clamp(s.velocity, THROW);
    }
    this.held = target.held;
    if (this.wait > 0) {
      this.wait -= dt;
      return false;
    }
    const steps = Math.max(1, Math.ceil(dt / STEP));
    for (let i = 0; i < steps; i++) this.advance(target, dt / steps);
    if (!this.flying || this.y > 0.005 || Math.abs(this.along - target.along) > ARRIVED) return false;
    this.flying = false;
    this.squashSpring.velocity += 2;
    return true;
  }

  private advance(target: Target, dt: number): void {
    const { x, h, z } = this;
    const { held } = target;
    x.step(target.along, held ? 40 : 12, held ? 0.9 : 0.75, dt);
    z.step(target.depth, held ? 40 : 12, held ? 0.9 : 0.8, dt);
    if (held) h.step(target.y, 40, 0.9, dt);
    else this.fall(dt);
    x.velocity = clamp(x.velocity, MAX_SPEED);
    h.velocity = clamp(h.velocity, MAX_SPEED);
    z.velocity = clamp(z.velocity, MAX_SPEED);
    this.rollSpring.step(clamp(x.velocity * 0.22, 0.35), 15, 0.35, dt);
    this.pitchSpring.step(clamp(h.velocity * -0.15, 0.3), 15, 0.4, dt);
    this.yawSpring.step(0, 9, 0.85, dt);
    this.squashSpring.step(0, 26, 0.35, dt);
    this.sizeSpring.step(target.size, 22, 0.55, dt);
  }

  private fall(dt: number): void {
    const { h } = this;
    if (h.value < 0) {
      // Sluppet under hyllen: fjæren løfter steinen opp igjen.
      h.step(0, 14, 1, dt);
      if (h.value > -0.0005) h.set(0);
      return;
    }
    if (h.value === 0 && h.velocity === 0) return;
    h.velocity -= GRAVITY * dt;
    h.value += h.velocity * dt;
    if (h.value > 0) return;
    const impact = -h.velocity;
    h.value = 0;
    h.velocity = impact * BOUNCE > REST_SPEED ? impact * BOUNCE : 0;
    this.squashSpring.velocity += Math.min(3, impact * 2);
  }
}
