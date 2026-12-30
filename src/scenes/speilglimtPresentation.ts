import type { MoveCommand } from '../core/commands';
import type { Tile } from '../core/tiles';

export interface HandBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export interface SpeilglimtHand {
  readonly glimt: HandBox;
  readonly undo: HandBox;
  readonly reset: HandBox;
  readonly cards: readonly { kind: 'wild' | 'remove'; box: HandBox }[];
}
export interface SpeilglimtInstruction {
  readonly text: string;
  /** Kort nok for glimtknappens undertekst, nær tommelen. */
  readonly short: string;
  readonly indices: readonly number[];
  readonly gap: number | null;
  readonly glyph: string | null;
}
export const speilglimtHandLayout = (width: number, height: number, wild: boolean, remove: boolean): SpeilglimtHand => {
  const content = Math.min(width, 480);
  const left = (width - content) / 2 + 16;
  const available = content - 32;
  const kinds: ('wild' | 'remove')[] = [...(wild ? ['wild' as const] : []), ...(remove ? ['remove' as const] : [])];
  const glimtWidth = kinds.length === 0 ? available : (available - 8) / 2;
  const cardWidth = kinds.length === 0 ? 0 : (available - glimtWidth - kinds.length * 8) / kinds.length;
  const box = (x: number, y: number, width: number): HandBox => ({ x, y, width, height: 44 });
  const lowerWidth = (available - 8) / 2;
  return {
    glimt: box(left + glimtWidth / 2, height - 88, glimtWidth),
    undo: box(left + lowerWidth / 2, height - 34, lowerWidth),
    reset: box(left + available - lowerWidth / 2, height - 34, lowerWidth),
    cards: kinds.map((kind, i) => ({ kind, box: box(left + glimtWidth + 8 + cardWidth / 2 + i * (cardWidth + 8), height - 88, cardWidth) })),
  };
};

const span = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const speilglimtInstruction = (move: MoveCommand, tiles: readonly Tile[], fixedLength = false): SpeilglimtInstruction => {
  switch (move.type) {
    case 'swap': return { text: 'Bytt de to markerte brikkene.', short: 'Bytt de to markerte', indices: [move.a, move.b], gap: null, glyph: '⇄' };
    case 'rotate': {
      const glyph = move.dir === 'left' ? '⟲' : '⟳';
      // Samme ord som i verktøymenyen.
      const way = fixedLength ? (move.dir === 'left' ? 'Mot klokka' : 'Med klokka') : move.dir === 'left' ? 'Venstre' : 'Høyre';
      return { text: `Roter det markerte utsnittet: ${glyph} ${way}.`, short: `Roter markert: ${glyph} ${way}`, indices: span(move.from, move.to), gap: null, glyph };
    }
    case 'mirror': return { text: 'Speil det markerte utsnittet: ⇋ Speil.', short: 'Speil markert: ⇋', indices: span(move.from, move.to), gap: null, glyph: '⇋' };
    case 'insertWild': return { text: 'Dra jokeren til +.', short: 'Dra jokeren til +', indices: [], gap: move.at, glyph: null };
    case 'remove': return { text: 'Dra den markerte brikken til Fjern.', short: 'Dra markert til Fjern',
      indices: tiles.flatMap((tile, index) => tile.id === move.tileId ? [index] : []), gap: null, glyph: '✕' };
  }
};

/** Vises først når spilleren har tjent et glimt; det første forklarer derfor hva det er til. */
export const speilglimtResultLine = (solved: number, balance: number, assisted: boolean, newlySolved: boolean): string => {
  const head = `Speilglimt · ${balance}${assisted ? ' · løst med hjelp' : ''}`;
  if (newlySolved && solved === 3) return `${head} · nytt! Det viser neste trekk`;
  if (newlySolved && solved % 3 === 0) return `${head} · nytt!`;
  return `${head} · ${solved >= 90 ? 'alle opptjent' : `${solved % 3}/3 til neste`}`;
};
