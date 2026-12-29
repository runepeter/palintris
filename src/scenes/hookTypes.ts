import type { GestureState, SegmentAction } from '../game/gestures';
import type { BoardMode } from '../game/modes/types';
import type { SessionView } from '../game/session';

/**
 * Rene typer for window.__palintris, uten Phaser eller Vite-avhengigheter.
 * e2e/board.spec.ts importerer TestHook herfra, så testens type følger den reelle
 * hook-formen i stedet for en håndkopiert kopi som kan gli ut av synk.
 */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface TestHook {
  readonly levelId: string;
  readonly mode: BoardMode['kind'];
  view(): SessionView;
  feedback(): { readonly matched: number; readonly total: number; readonly gained: number; readonly flow: number };
  screenLayout(): {
    readonly slots: ReadonlyArray<ScreenPoint & { index: number }>;
    readonly gaps: ReadonlyArray<ScreenPoint & { at: number }>;
    readonly tile: number;
  };
  menu(): ReadonlyArray<ScreenPoint & { action: SegmentAction }> | null;
  zones(): { readonly wild: ScreenPoint; readonly remove: ScreenPoint; readonly undo: ScreenPoint; readonly reset: ScreenPoint };
  busy(): boolean;
  stickyPreview(): readonly { a: number; b: number }[];
  renderedTiles(): ReadonlyArray<{ id: number; x: number; y: number; alpha: number; scaleX: number; scaleY: number; size: number }>;
  state(): GestureState;
  /** Blitz: tid igjen. Daglig/kampanje: aktiv tid brukt. */
  clockMs(): number;
  bannerVisible(): boolean;
  /** Bannerets skala, og bredden på ramme og bredeste tekst før skalering. */
  bannerBox(): { readonly scale: number; readonly width: number; readonly textWidth: number } | null;
  /** Sant mens kampanjeintroen står. Nivåer uten intro, og sette introer, gir usant. */
  introVisible(): boolean;
  /** Lukker introen som «Skjønner» ville gjort, og merker den som sett. */
  dismissIntro(): void;
}

export interface ExpeditionUi {
  readonly phase: string;
  readonly buttons: readonly { id: string; x: number; y: number }[];
}

declare global {
  interface Window {
    __palintris?: TestHook;
    __expedition?: ExpeditionUi;
  }
}
