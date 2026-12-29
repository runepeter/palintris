export type OpName = 'swap' | 'rotate' | 'mirror' | 'insertWild' | 'remove';

export const ALL_OPS: readonly OpName[] = ['swap', 'rotate', 'mirror', 'insertWild', 'remove'];
export const MIN_LENGTH = 3;
export const MAX_LENGTH = 14;

export interface Rules {
  readonly allowedOps: ReadonlySet<OpName>;
  readonly minLength: number;
  readonly maxLength: number;
  /** Når satt må hvert utsnitt som roteres eller speiles ha nøyaktig denne lengden. */
  readonly segmentLength?: number;
}

/** Kortere utsnitt enn tre er et nabobytte (Roter) eller uten virkning (Speil). */
export const MIN_SEGMENT_LENGTH = 3;

export type SegmentTool = 'rotate' | 'mirror';

/**
 * Fast lengde gjør brettet til ett verktøy: «Roter 3» eller «Speil 4», aldri begge og aldri med Bytt.
 * Hvert ekstra verktøy korter ned veien og lar grådig spill nå målet oftere. Lås, joker og Fjern kan kombineres fritt.
 * Uten Roter og Speil har lengden ingen mening og utelates.
 */
export const makeRules = (ops: readonly OpName[], segmentLength?: number): Rules => {
  const allowedOps = new Set(ops);
  const base = { allowedOps, minLength: MIN_LENGTH, maxLength: MAX_LENGTH };
  if (segmentLength === undefined || (!allowedOps.has('rotate') && !allowedOps.has('mirror'))) return base;
  if (allowedOps.has('rotate') && allowedOps.has('mirror')) throw new Error('Fast lengde krever enten Roter eller Speil, ikke begge');
  if (allowedOps.has('swap')) throw new Error('Fast lengde kan ikke kombineres med Bytt');
  if (!Number.isInteger(segmentLength) || segmentLength < MIN_SEGMENT_LENGTH || segmentLength > MAX_LENGTH) {
    throw new Error(`Ugyldig fast lengde: ${segmentLength}`);
  }
  return { ...base, segmentLength };
};

/** Brettets verktøy med fast lengde, eller null når utsnittet er fritt eller ikke finnes. */
export const fixedTool = (rules: Pick<Rules, 'allowedOps' | 'segmentLength'>): { readonly tool: SegmentTool; readonly length: number } | null =>
  rules.segmentLength === undefined ? null : { tool: rules.allowedOps.has('mirror') ? 'mirror' : 'rotate', length: rules.segmentLength };
