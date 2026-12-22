import type { SessionView } from '../game/session';
import type { ButtonId } from './table';
import type { XRDevice } from 'iwer';

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Testkrok for e2e. Finnes bare i dev. */
export interface VrHook {
  readonly device: XRDevice | null;
  levelId(): string;
  view(): SessionView;
  message(): string;
  selection(): { readonly from: number; readonly to: number } | null;
  held(): number;
  slot(i: number): WorldPoint;
  slotScreen(i: number): { readonly x: number; readonly y: number };
  button(id: ButtonId): (WorldPoint & { readonly visible: boolean; readonly screen: { readonly x: number; readonly y: number } });
  /** Der verdenens gulv ligger, og portalens midtpunkt. */
  world(): { readonly floor: number; readonly portal: WorldPoint; readonly awake: number };
  drawCalls(): number;
  triangles(): number;
}

declare global {
  interface Window {
    __palintrisVr?: VrHook;
  }
}
