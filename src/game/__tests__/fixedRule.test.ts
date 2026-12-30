import { describe, expect, it } from 'vitest';
import { ruleName, ruleText } from '../fixedRule';

describe('fast regel', () => {
  it('navngir verktøy og lengde', () => {
    expect(ruleName({ tool: 'mirror', length: 4 })).toBe('Speil 4');
    expect(ruleName({ tool: 'rotate', length: 3 })).toBe('Roter 3');
    expect(ruleText({ tool: 'mirror', length: 6 })).toBe('Hvert trekk snur nøyaktig seks brikker på rad.');
  });
});
