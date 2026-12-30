import { makeRules } from '../core/rules';
import { fixedToolName } from './operations';

/** Verktøy og lengde slik spilleren ser dem: «Speil 4» eller «Roter 3». */
export interface FixedRule {
  readonly tool: 'mirror' | 'rotate';
  readonly length: number;
}

const COUNT_WORDS = ['null', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti'] as const;

const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n);

export const ruleName = (rule: FixedRule): string => fixedToolName(makeRules([rule.tool], rule.length)) ?? '';

export const ruleText = (rule: FixedRule): string => rule.tool === 'mirror'
  ? `Hvert trekk snur nøyaktig ${countWord(rule.length)} brikker på rad.`
  : `Hvert trekk flytter ${countWord(rule.length)} brikker på rad ett hakk rundt.`;
