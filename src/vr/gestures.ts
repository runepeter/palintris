import type { MoveCommand } from '../core/commands';
import type { OpName } from '../core/rules';
import { fixedWindow, type SegmentAction } from '../game/gestures';
import { segmentOptions } from '../game/operations';
import { slotAt, type ArcPoint } from './arc';

export type HandId = 'left' | 'right';
export type GrabResult = 'held' | 'taken' | 'noSegment';

export interface Span {
  readonly from: number;
  readonly to: number;
}

export type Preview =
  | { readonly kind: 'swap'; readonly from: number; readonly to: number }
  | { readonly kind: 'segment'; readonly from: number; readonly to: number; readonly action: SegmentAction | null };

export interface GestureEnv {
  count(): number;
  allowed(): ReadonlySet<OpName>;
  /** Fast utsnittslengde. Da legges utsnittet midt mellom grepene, uansett hvor langt fra hverandre de er. */
  segmentLength?(): number | undefined;
}

interface Grip {
  readonly slot: number;
  start: ArcPoint;
  point: ArcPoint;
  travel: number;
}

const TAP_TRAVEL = 0.025;
const TWIST = Math.PI / 4;
/** I bordets mål, som PUSH. Vide grep når 45° først ved stor høydeforskjell. Denne grensen holder vrien liten. */
const TWIST_HEIGHT = 0.16;
/** Prøvd på brillene. Uavhengig av steinstørrelsen, så store steiner ikke krever større armbevegelse. */
const PUSH = 0.05;

const distance = (a: ArcPoint, b: ArcPoint): number => Math.hypot(a.along - b.along, a.y - b.y, a.depth - b.depth);

const heading = (from: ArcPoint, to: ArcPoint): number => Math.atan2(to.y - from.y, to.along - from.along);

const command = (action: SegmentAction, { from, to }: Span): MoveCommand =>
  action === 'mirror' ? { type: 'mirror', from, to } : { type: 'rotate', from, to, dir: action === 'rotateLeft' ? 'left' : 'right' };

/**
 * Oversetter grep til kommandoer. Kjernen avgjør om trekket er lovlig; også ulovlige
 * trekk sendes videre, slik at spilleren får grunnen.
 */
export class BoardGestures {
  selection: Span | null = null;
  private readonly grips = new Map<HandId, Grip>();

  constructor(private readonly env: GestureEnv) {}

  get held(): readonly (Grip & { readonly hand: HandId })[] {
    return [...this.grips].map(([hand, grip]) => ({ ...grip, hand }));
  }

  get preview(): Preview | null {
    const span = this.heldSpan();
    if (span !== null) return { kind: 'segment', from: span.from, to: span.to, action: this.twoHandAction() };
    const grip = [...this.grips.values()][0];
    if (grip === undefined) return null;
    const to = slotAt(grip.point, this.env.count());
    return to === null || to === grip.slot ? null : { kind: 'swap', from: grip.slot, to };
  }

  /** Trekket et drag eller tohåndsgrep gir ved slipp nå. Trykk avgjøres først i release. */
  get pending(): MoveCommand | null {
    const preview = this.preview;
    if (preview === null) return null;
    if (preview.kind === 'swap') return { type: 'swap', a: preview.from, b: preview.to };
    return preview.action === null ? null : command(preview.action, preview);
  }

  grab(hand: HandId, slot: number, point: ArcPoint): GrabResult {
    const other = [...this.grips].find(([id]) => id !== hand)?.[1];
    if (other !== undefined) {
      if (other.slot === slot) return 'taken';
      if (!this.hasSegmentTools()) return 'noSegment';
      other.start = other.point;
      this.selection = null;
    }
    this.grips.set(hand, { slot, start: point, point, travel: 0 });
    return 'held';
  }

  move(hand: HandId, point: ArcPoint): void {
    const grip = this.grips.get(hand);
    if (grip === undefined) return;
    grip.point = point;
    grip.travel = Math.max(grip.travel, distance(grip.start, point));
  }

  /** `dropped` betyr at steinen ble sluppet uten å ha et sted å gå. */
  release(hand: HandId): MoveCommand | 'dropped' | null {
    const grip = this.grips.get(hand);
    if (grip === undefined) return null;
    const { preview, pending } = this;
    this.grips.clear();
    if (preview?.kind === 'segment') {
      if (pending === null) this.selection = { from: preview.from, to: preview.to };
      return pending;
    }
    // Terskelen skiller skjelving fra drag, men et bytte som vises skal alltid gjelde.
    if (preview === null && grip.travel <= TAP_TRAVEL) return this.tap(grip.slot);
    this.selection = null;
    return pending ?? 'dropped';
  }

  /** Mistet sporing, systemmeny eller avsluttet økt: ingenting skal koste et trekk. */
  cancel(): void {
    this.grips.clear();
    this.selection = null;
  }

  act(action: SegmentAction): MoveCommand | null {
    const span = this.selection;
    if (span === null || span.from === span.to) return null;
    this.cancel();
    return command(action, span);
  }

  private tap(slot: number): MoveCommand | null {
    const length = this.env.segmentLength?.();
    if (length !== undefined) {
      this.selection = fixedWindow(slot, this.env.count(), length);
      return null;
    }
    const anchor = this.selection;
    this.selection = null;
    if (anchor === null || anchor.from !== anchor.to) {
      this.selection = { from: slot, to: slot };
      return null;
    }
    if (anchor.from === slot) return null;
    if (Math.abs(anchor.from - slot) === 1 || !this.hasSegmentTools()) return { type: 'swap', a: anchor.from, b: slot };
    this.selection = { from: Math.min(anchor.from, slot), to: Math.max(anchor.from, slot) };
    return null;
  }

  private hasSegmentTools(): boolean {
    return segmentOptions(this.env.allowed(), this.env.count()).length > 0;
  }

  private ends(): readonly [Grip, Grip] | null {
    const [a, b] = [...this.grips.values()];
    if (a === undefined || b === undefined) return null;
    return a.slot < b.slot ? [a, b] : [b, a];
  }

  private heldSpan(): Span | null {
    const ends = this.ends();
    if (ends === null) return null;
    const [from, to] = [ends[0].slot, ends[1].slot];
    const length = this.env.segmentLength?.();
    return length === undefined ? { from, to } : fixedWindow(Math.floor((from + to) / 2), this.env.count(), length);
  }

  private twoHandAction(): SegmentAction | null {
    const ends = this.ends();
    if (ends === null) return null;
    const [a, b] = ends;
    const turn = heading(a.point, b.point) - heading(a.start, b.start);
    const rise = b.point.y - a.point.y - (b.start.y - a.start.y);
    if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) >= TWIST || Math.abs(rise) >= TWIST_HEIGHT) return 'mirror';
    const da = a.point.along - a.start.along;
    const db = b.point.along - b.start.along;
    if (Math.min(da, db) >= PUSH) return 'rotateRight';
    if (Math.max(da, db) <= -PUSH) return 'rotateLeft';
    return null;
  }
}
