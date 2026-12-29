/**
 * Mål på hvor mye et brett med ett verktøy og fast utsnittslengde krever av spilleren.
 * Brukes av forslagsskriptet og av byggingen av dagens brett.
 */
import { randInt, type Rng } from '../src/core/rng';

export interface FixedRule {
  readonly tool: 'mirror' | 'rotate';
  readonly length: number;
}

const GREEDY_RUNS = 200;

const neighbours = (s: string, rule: FixedRule): string[] => {
  const len = rule.length;
  const out: string[] = [];
  for (let from = 0; from + len <= s.length; from++) {
    const seg = s.slice(from, from + len);
    const put = (next: string): void => { out.push(s.slice(0, from) + next + s.slice(from + len)); };
    if (rule.tool === 'mirror') put([...seg].reverse().join(''));
    else { put(seg.slice(1) + seg.slice(0, 1)); put(seg.slice(-1) + seg.slice(0, -1)); }
  }
  return out;
};
export const mismatches = (s: string, depth = Math.floor(s.length / 2)): number => {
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
export const distances = (bag: string, rule: FixedRule): Map<string, number> => {
  let edge = arrangements(bag).filter((s) => mismatches(s) === 0);
  const dist = new Map(edge.map((s) => [s, 0]));
  for (let d = 1; edge.length > 0; d++) {
    const next: string[] = [];
    for (const s of edge) for (const n of neighbours(s, rule)) if (!dist.has(n)) { dist.set(n, d); next.push(n); }
    edge = next;
  }
  return dist;
};
/** Lik nøkkel for brett som bare skilles av farger og speilvending. */
export const canonical = (s: string): string => {
  const code = (t: string): string => { const seen = new Map<string, string>(); return [...t].map((c) => seen.get(c) ?? (seen.set(c, 'ABCDEFGH'.charAt(seen.size)), seen.get(c))).join(''); };
  return [code(s), code([...s].reverse().join(''))].sort()[0] ?? s;
};
/** Utenfra og inn: korteste vei til at neste ytre par matcher. Alle like korte veier følges, så tallet er beste utfall. */
export const recipe = (start: string, rule: FixedRule): number => {
  let states = [start];
  let moves = 0;
  for (let depth = 1; depth <= Math.floor(start.length / 2); depth++) {
    let edge = states;
    const seen = new Set(edge);
    let hits = edge.filter((x) => mismatches(x, depth) === 0);
    while (hits.length === 0 && edge.length > 0) {
      moves++;
      edge = [...new Set(edge.flatMap((x) => neighbours(x, rule)))].filter((x) => !seen.has(x));
      for (const x of edge) seen.add(x);
      hits = edge.filter((x) => mismatches(x, depth) === 0);
    }
    if (hits.length === 0) return Infinity;
    states = hits;
  }
  return moves;
};
/** Andel spill som når målet når hvert trekk velges etter flest like par, tilfeldig ved likhet. */
export const greedy = (start: string, rule: FixedRule, target: number, rng: Rng): number => {
  let hits = 0;
  for (let run = 0; run < GREEDY_RUNS; run++) {
    let s = start;
    const seen = new Set([s]);
    for (let m = 0; m < target && mismatches(s) > 0; m++) {
      const options = neighbours(s, rule).filter((n) => !seen.has(n));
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
export const shortest = (s: string, rule: FixedRule, dist: Map<string, number>): number => {
  const d = dist.get(s) ?? 0;
  return d === 0 ? 1 : neighbours(s, rule).filter((n) => dist.get(n) === d - 1).reduce((sum, n) => sum + shortest(n, rule, dist), 0);
};
