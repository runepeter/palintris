import { describe, expect, it } from 'vitest';
import { makeRules } from '../../core/rules';
import { operationSummary, segmentOptions } from '../operations';

describe('operation guidance', () => {
  it('viser ingen segmentvalg på brett med bare nabobytte', () => {
    const rules = makeRules(['swap']);

    expect(segmentOptions(rules.allowedOps, 4)).toEqual([]);
    expect(operationSummary(rules)).toBe('Tillatt: Bytt naboer');
  });

  it('viser begge rotasjonsretninger når rotasjon er tillatt', () => {
    const rules = makeRules(['swap', 'rotate']);

    expect(segmentOptions(rules.allowedOps, 2)).toEqual([
      { action: 'rotateLeft', enabled: true },
      { action: 'rotateRight', enabled: true },
    ]);
    expect(operationSummary(rules)).toBe('Tillatt: Bytt · Roter (hold og dra)');
  });

  it('viser speil som deaktivert med færre enn tre brikker', () => {
    const rules = makeRules(['swap', 'rotate', 'mirror']);

    expect(segmentOptions(rules.allowedOps, 2)).toContainEqual({ action: 'mirror', enabled: false });
    expect(segmentOptions(rules.allowedOps, 3)).toContainEqual({ action: 'mirror', enabled: true });
    expect(operationSummary(rules)).toBe('Tillatt: Bytt · Roter · Speil (hold og dra)');
  });
});

describe('avvisningstekst', () => {
  it('kan utelate gestehintet der teksten allerede er lang', () => {
    expect(operationSummary(makeRules(['swap', 'rotate', 'mirror']), false)).toBe('Tillatt: Bytt · Roter · Speil');
  });
});

describe('fast lengde', () => {
  it('står i verktøylinjen med gesten som flytter rammen', () => {
    expect(operationSummary(makeRules(['mirror'], 4))).toBe('Tillatt: Speil 4 (dra rammen)');
    expect(operationSummary(makeRules(['rotate', 'insertWild', 'remove'], 5))).toBe('Tillatt: Roter 5 (dra rammen) · Joker · Fjern');
    expect(operationSummary(makeRules(['rotate'], 3), false)).toBe('Tillatt: Roter 3');
  });
});
