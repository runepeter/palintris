import { describe, expect, it } from 'vitest';
import { makeRules, type OpName } from '../../core/rules';
import { FIRST_FRAME_ID, helpSpec, isFirstHelp, knowsFrame } from '../help';
import { introFor, introSatisfiedBy } from '../intro';

const ALL: readonly OpName[] = ['swap', 'rotate', 'mirror', 'insertWild', 'remove'];
const subsets = (): ReadonlySet<OpName>[] =>
  Array.from({ length: 1 << ALL.length }, (_, mask) => new Set(ALL.filter((_, i) => (mask & (1 << i)) !== 0))).filter((s) => s.size > 0);

describe('hjelp på brettet', () => {
  it('forklarer verktøyene brettet faktisk tillater', () => {
    expect(helpSpec(makeRules(['swap'])).text).toContain('naboen');
    expect(helpSpec(makeRules(['swap', 'rotate'])).text).toContain('hold og dra');
    expect(helpSpec(makeRules(['swap', 'mirror'])).text).toContain('hold og dra');
    const hand = helpSpec(makeRules(['swap', 'insertWild', 'remove']));
    expect(hand.text).toContain('Joker');
    expect(hand.text).toContain('Fjern');
    expect(helpSpec(makeRules(['swap', 'insertWild'])).text).not.toContain('Fjern');
  });

  it('holder seg til to korte linjer og en kort form som ikke avkortes på 360 px', () => {
    for (const ops of subsets()) {
      const spec = helpSpec({ allowedOps: ops });
      const lines = spec.text.split('\n');
      expect(lines.length, [...ops].join()).toBeLessThanOrEqual(2);
      for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(44);
      expect((spec.compactText ?? '').length, spec.compactText).toBeLessThanOrEqual(30);
    }
  });

  it('lukkes av første godtatte trekk og er ikke en intro som merkes sett', () => {
    const spec = helpSpec(makeRules(ALL));
    expect(spec.id).toBe('help');
    expect(introSatisfiedBy(spec, { type: 'swap', a: 0, b: 1 })).toBe(true);
    expect(introSatisfiedBy(spec, { type: 'undo' })).toBe(true);
  });
});

describe('hjelp for fast lengde', () => {
  it('navngir lengden og holder seg innenfor samme plass', () => {
    for (const tool of ['rotate', 'mirror'] as const) for (const length of [3, 4, 5, 10]) for (const hand of [[], ['insertWild', 'remove']] as const) {
      const spec = helpSpec(makeRules([tool, ...hand], length));
      expect(spec.text).toContain(`${tool === 'mirror' ? 'Speil' : 'Roter'} ${length}: dra rammen`);
      expect(spec.text).not.toContain('old og dra');
      for (const line of spec.text.split('\n')) expect(line.length, line).toBeLessThanOrEqual(44);
      expect((spec.compactText ?? '').length).toBeLessThanOrEqual(30);
      if (hand.length > 0) expect(spec.text).toContain('Joker');
    }
  });

  it('rammen læres én gang, uansett hvor den først ble vist', () => {
    expect(knowsFrame(['w2-01', 'w3-01', 'first-tools'])).toBe(false);
    expect(knowsFrame([FIRST_FRAME_ID])).toBe(true);
    expect(knowsFrame([introFor('w2-01', makeRules(['rotate'], 3))?.id ?? ''])).toBe(true);
    expect(isFirstHelp(FIRST_FRAME_ID)).toBe(true);
  });
});

describe('kort form', () => {
  it('prioriterer gesten for utsnitt, deretter hånden', () => {
    expect(helpSpec(makeRules(['swap', 'rotate', 'insertWild', 'remove'])).compactText).toContain('Hold og dra');
    expect(helpSpec(makeRules(['swap', 'insertWild', 'remove'])).compactText).toContain('Fjern');
  });
});
