/**
 * Foreslår prøvebrett med fast utsnittslengde. Skriver kandidater per verktøy og mål:
 * hvor ofte grådig spill treffer målet, om utenfra-og-inn-oppskriften gjør det, og antall korteste løsninger.
 * Kjør: npx tsx scripts/suggest-fixed-length.ts
 */
import { createRng } from '../src/core/rng';
import { canonical, distances, greedy, mismatches, recipe, shortest, type FixedRule } from './fixedLengthQuality';

const RULES: readonly FixedRule[] = [{ tool: 'mirror', length: 4 }, { tool: 'rotate', length: 3 }];
const rng = createRng(20261222);

for (const rule of RULES) for (const bag of ['AABBCC', 'AABBCCD', 'AABBCCDD']) {
  const dist = distances(bag, rule);
  const unique = new Map([...dist.keys()].map((s) => [canonical(s), s]));
  for (const target of [2, 3, 4, 5]) {
    const rows = [...unique.values()].filter((s) => dist.get(s) === target)
      .map((s) => ({ s, greedy: greedy(s, rule, target, rng), recipe: recipe(s, rule), ways: shortest(s, rule, dist), start: Math.floor(s.length / 2) - mismatches(s) }));
    rows.sort((a, b) => a.greedy - b.greedy || a.ways - b.ways);
    const hard = rows.filter((r) => r.greedy <= 0.1 && r.recipe > target);
    console.log(`${rule.tool} ${rule.length} · ${bag.length} brikker · mål ${target}: ${rows.length} brett, ${hard.length} motstår begge`);
    for (const r of (target === 2 ? [...rows].reverse() : hard).slice(0, 6)) console.log(`  ${r.s}  grådig ${Math.round(r.greedy * 100)}%  oppskrift ${r.recipe}  løsninger ${r.ways}  par ved start ${r.start}`);
  }
}
