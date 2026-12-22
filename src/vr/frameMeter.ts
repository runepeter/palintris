const WINDOW_MS = 1000;

/** Snitt skjuler hakk, så tregeste bilde i vinduet vises også. */
export class FrameMeter {
  private last: number | null = null;
  private since = 0;
  private frames = 0;
  private worst = 0;
  private summary = 'måler …';

  tick(now: number): void {
    if (this.last === null || now < this.last) {
      this.last = now;
      this.since = now;
      return;
    }
    this.worst = Math.max(this.worst, now - this.last);
    this.last = now;
    this.frames++;
    const elapsed = now - this.since;
    if (elapsed < WINDOW_MS) return;
    this.summary = `${Math.round((this.frames * 1000) / elapsed)} bilder/s · tregeste ${this.worst.toFixed(1)} ms`;
    this.since = now;
    this.frames = 0;
    this.worst = 0;
  }

  text(drawCalls: number): string {
    return `${this.summary} · ${drawCalls} tegnekall`;
  }
}
