/**
 * Foreslår prøvebrett med fast utsnittslengde. Skriver kandidater per verktøy og mål:
 * hvor ofte grådig spill treffer målet, om utenfra-og-inn-oppskriften gjør det, og antall korteste løsninger.
 * Kjør: npx tsx scripts/suggest-fixed-length.ts
 */
import { createRng, randInt } from '../src/core/rng';

type Tool = 'mirror' | 'rotate';
const LENGTH: Readonly<Record<Tool, number>> = { mirror: 4, rotate: 3 };
const GREEDY_RUNS = 200;

const neighbours = (s: string, tool: Tool): string[] => {
  const len = LENGTH[tool];
  const out: string[] = [];
  for (let from = 0; from + len <= s.length; from++) {
    const seg = s.slice(from, from + len);
    const put = (next: string): void => { out.push(s.slice(0, from) + next + s.slice(from + len)); };
    if (tool === 'mirror') put([...seg].reverse().join(''));
    else { put(seg.slice(1) + seg.slice(0, 1)); put(seg.slice(-1) + seg.slice(0, -1)); }
  }
  return out;
};
const mismatches = (s: string, depth = Math.floor(s.length / 2)): number => {
  let n = 0;
  for (let i = 0; i < depth; i++) if (s[i] !== s[s.length - 1 - i]) n++;
  return n;
};
const arrangements = (bag: string): string[] => {
  let out = new Set(['']);
  for (const c of bag) {
    const next = new Set<string>();
    for (const s of out) for (let i = 0; i <= s.length; i++) next.add(s.slice(0, i) + c + s.slice(i));
    out = next;
  }
  return [...out];
};
/** Begge verktøyene er sine egne inverser som nabomengde, så avstand fra målene er avstand til mål. */
const distances = (bag: string, tool: Tool): Map<string, number> => {
  let edge = arrangements(bag).filter((s) => mismatches(s) === 0);
  const dist = new Map(edge.map((s) => [s, 0]));
  for (let d = 1; edge.length > 0; d++) {
    const next: string[] = [];
    for (const s of edge) for (const n of neighbours(s, tool)) if (!dist.has(n)) { dist.set(n, d); next.push(n); }
    edge = next;
  }
  return dist;
};
const canonical = (s: string): string => {
  const code = (t: string): string => { const seen = new Map<string, string>(); return [...t].map((c) => seen.get(c) ?? (seen.set(c, 'ABCDEFGH'.charAt(seen.size)), seen.get(c))).join(''); };
  return [code(s), code([...s].reverse().join(''))].sort()[0] ?? s;
};
/** Utenfra og inn: korteste vei til at neste ytre par matcher. Alle like korte veier følges, så tallet er beste utfall. */
const recipe = (start: string, tool: Tool): number => {
  let states = [start];
  let moves = 0;
  for (let depth = 1; depth <= Math.floor(start.length / 2); depth++) {
    let edge = states;
    const seen = new Set(edge);
    let hits = edge.filter((x) => mismatches(x, depth) === 0);
    while (hits.length === 0 && edge.length > 0) {
      moves++;
      edge = [...new Set(edge.flatMap((x) => neighbours(x, tool)))].filter((x) => !seen.has(x));
      for (const x of edge) seen.add(x);
      hits = edge.filter((x) => mismatches(x, depth) === 0);
    }
    if (hits.length === 0) return Infinity;
    states = hits;
  }
  return moves;
};
const rng = createRng(20261222);
const greedy = (start: string, tool: Tool, target: number): number => {
  let hits = 0;
  for (let run = 0; run < GREEDY_RUNS; run++) {
    let s = start;
    const seen = new Set([s]);
    for (let m = 0; m < target && mismatches(s) > 0; m++) {
      const options = neighbours(s, tool).filter((n) => !seen.has(n));
      const best = Math.min(...options.map((n) => mismatches(n)));
      const good = options.filter((n) => mismatches(n) === best);
      const pick = good[randInt(rng, 0, good.length - 1)];
      if (pick === undefined) break;
      s = pick;
      seen.add(s);
    }
    if (mismatches(s) === 0) hits++;
  }
  return hits / GREEDY_RUNS;
};
const shortest = (s: string, tool: Tool, dist: Map<string, number>): number => {
  const d = dist.get(s) ?? 0;
  return d === 0 ? 1 : neighbours(s, tool).filter((n) => dist.get(n) === d - 1).reduce((sum, n) => sum + shortest(n, tool, dist), 0);
};

for (const tool of ['mirror', 'rotate'] as const) for (const bag of ['AABBCC', 'AABBCCD', 'AABBCCDD']) {
  const dist = distances(bag, tool);
  const unique = new Map([...dist.keys()].map((s) => [canonical(s), s]));
  for (const target of [2, 3, 4, 5]) {
    const rows = [...unique.values()].filter((s) => dist.get(s) === target)
      .map((s) => ({ s, greedy: greedy(s, tool, target), recipe: recipe(s, tool), ways: shortest(s, tool, dist), start: Math.floor(s.length / 2) - mismatches(s) }));
    rows.sort((a, b) => a.greedy - b.greedy || a.ways - b.ways);
    const hard = rows.filter((r) => r.greedy <= 0.1 && r.recipe > target);
    console.log(`${tool} ${LENGTH[tool]} · ${bag.length} brikker · mål ${target}: ${rows.length} brett, ${hard.length} motstår begge`);
    for (const r of (target === 2 ? [...rows].reverse() : hard).slice(0, 6)) console.log(`  ${r.s}  grådig ${Math.round(r.greedy * 100)}%  oppskrift ${r.recipe}  løsninger ${r.ways}  par ved start ${r.start}`);
  }
}
