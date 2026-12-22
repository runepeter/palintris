const RISE = 1.6;
const FADE = 2.2;
/** Meter i sekundet. Lyset når himmelen bak spilleren etter et par sekunder. */
const SPREAD = 11;
const EVERYWHERE = 400;
/** Så svakt at det ikke synes når lyset trekkes helt tilbake, klart for neste bølge. */
const UNSEEN = 0.02;

/** Hvor våken verdenen er, 0–1, og hvor langt lyset har nådd fra portalen. */
export class Wake {
  level = 0;
  reach = 0;

  constructor(private readonly reducedMotion: boolean) {}

  step(solved: boolean, dt: number): void {
    const goal = solved ? 1 : 0;
    this.level += (goal - this.level) * (1 - Math.exp((-dt * 3) / (solved ? RISE : FADE)));
    if (Math.abs(goal - this.level) < 0.002) this.level = goal;
    if (this.reducedMotion) this.reach = EVERYWHERE;
    else if (solved) this.reach = Math.min(EVERYWHERE, this.reach + SPREAD * dt * (1 + this.reach / 12));
    else if (this.level < UNSEEN) this.reach = 0;
  }
}
