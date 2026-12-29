import { fixedTool, type OpName, type Rules } from '../core/rules';
import type { SegmentAction } from './gestures';

export interface SegmentOption {
  readonly action: SegmentAction;
  readonly enabled: boolean;
}

export const segmentOptions = (allowed: ReadonlySet<OpName>, length: number): readonly SegmentOption[] => {
  const options: SegmentOption[] = [];
  if (allowed.has('rotate')) options.push({ action: 'rotateLeft', enabled: true });
  if (allowed.has('mirror')) options.push({ action: 'mirror', enabled: length >= 3 });
  if (allowed.has('rotate')) options.push({ action: 'rotateRight', enabled: true });
  return options;
};

/** «Speil 4» eller «Roter 3» når utsnittet har fast lengde, ellers null. */
export const fixedToolName = (rules: Pick<Rules, 'allowedOps' | 'segmentLength'>): string | null => {
  const fixed = fixedTool(rules);
  return fixed === null ? null : `${fixed.tool === 'mirror' ? 'Speil' : 'Roter'} ${fixed.length}`;
};

export const operationSummary = (rules: Pick<Rules, 'allowedOps' | 'segmentLength'>, gestureHint = true): string => {
  const allowed = rules.allowedOps;
  const fixed = fixedToolName(rules);
  const labels: string[] = [];
  if (allowed.has('swap')) labels.push(allowed.size === 1 ? 'Bytt naboer' : 'Bytt');
  if (fixed !== null) labels.push(fixed);
  else {
    if (allowed.has('rotate')) labels.push('Roter');
    if (allowed.has('mirror')) labels.push('Speil');
  }
  // Gesten for utsnitt læres bare i én intro; minn om den der den trengs.
  if (gestureHint && (allowed.has('rotate') || allowed.has('mirror'))) labels.push(`${labels.pop() ?? ''} (${fixed === null ? 'hold og dra' : 'dra rammen'})`);
  if (allowed.has('insertWild')) labels.push('Joker');
  if (allowed.has('remove')) labels.push('Fjern');
  return `Tillatt: ${labels.join(' · ')}`;
};
