import type { IntroSpec } from './intro';

/** Verktøy og lengde slik spilleren ser dem: «Speil 4» eller «Roter 3». */
export interface FixedRule {
  readonly tool: 'mirror' | 'rotate';
  readonly length: number;
}

const COUNT_WORDS = ['null', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti'] as const;

const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n);

export const ruleName = (rule: FixedRule): string => `${rule.tool === 'mirror' ? 'Speil' : 'Roter'} ${rule.length}`;

export const ruleText = (rule: FixedRule): string => rule.tool === 'mirror'
  ? `Hvert trekk snur nøyaktig ${countWord(rule.length)} brikker på rad.`
  : `Hvert trekk flytter ${countWord(rule.length)} brikker på rad ett hakk rundt.`;

/** Vist én gang i Daglig, og bak «?» på alle dagsbrett. */
export const DAILY_RULE_ID = 'daily-rule';

export const dailyRuleIntro = (rule: FixedRule): IntroSpec => {
  const choice = rule.tool === 'mirror' ? '⇋' : '⟲ eller ⟳';
  return {
    id: DAILY_RULE_ID,
    mechanic: rule.tool,
    title: `Dagens regel: ${ruleName(rule)}`,
    text: `Like brikker skal stå rett overfor hverandre.\nTrykk på brettet, dra rammen og velg ${choice}.`,
    compactText: `${ruleName(rule)}: dra rammen, velg ${choice}.`,
    gesture: 'drag',
  };
};
