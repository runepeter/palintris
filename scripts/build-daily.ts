/**
 * Bygger listen over dagens brett: ett verktøy med fast lengde per dag, 9 eller 10 brikker.
 * Hvert brett må motstå både grådig spill og å pare brikkene utenfra og inn, og ingen brett
 * er like etter fargebytte og speilvending. Samme frø gir samme liste.
 * Kjør: npm run build:daily
 */
import { writeFileSync } from 'node:fs';
import { DAILY_CYCLE, DAILY_RULES, DAILY_TARGETS, DAILY_VERSION, type DailyPuzzle, type DailyRule } from '../src/content/daily';
import { createRng, shuffle } from '../src/core/rng';
import { canonical, distances, greedy, recipe } from './fixedLengthQuality';

const MAX_GREEDY = 0.1;
const COLORS = [...'ABCDEF'];
const BAGS = ['AABBCCDDE', 'AABBCCDDEE'];
/** Helgen får alltid det største brettet. */
const WEEKEND_BAGS = ['AABBCCDDEE'];
const SATURDAY = 5;

const rng = createRng(20261229);

/** Unike brett per regel, brettstørrelse og mål, i tilfeldig rekkefølge. */
const pools = new Map<string, string[]>();
const poolKey = (rule: DailyRule, bag: string, target: number): string => `${rule.tool}${rule.length}|${bag}|${target}`;
for (const rule of DAILY_RULES) for (const bag of BAGS) {
  const unique = new Map<string, number>();
  for (const [symbols, d] of distances(bag, rule)) if (DAILY_TARGETS.includes(d)) unique.set(canonical(symbols), d);
  for (const target of new Set(DAILY_TARGETS)) {
    pools.set(poolKey(rule, bag, target), shuffle(rng, [...unique].filter(([, d]) => d === target).map(([symbols]) => symbols)));
  }
}

const recolor = (symbols: string): string => {
  const colors = shuffle(rng, COLORS);
  return [...symbols].map((c) => colors['ABCDEF'.indexOf(c)] ?? c).join('');
};

const take = (rule: DailyRule, bags: readonly string[], target: number): string | null => {
  for (const bag of bags) {
    const pool = pools.get(poolKey(rule, bag, target)) ?? [];
    for (let symbols = pool.pop(); symbols !== undefined; symbols = pool.pop()) {
      if (recipe(symbols, rule) > target && greedy(symbols, rule, target, rng) <= MAX_GREEDY) return symbols;
    }
  }
  return null;
};

const puzzles: DailyPuzzle[] = [];
for (let i = 0; i < DAILY_CYCLE; i++) {
  const rule = DAILY_RULES[i % DAILY_RULES.length];
  const target = DAILY_TARGETS[i % 7];
  if (rule === undefined || target === undefined) throw new Error(`mangler regel eller mål for dag ${i}`);
  const symbols = take(rule, i % 7 >= SATURDAY ? WEEKEND_BAGS : shuffle(rng, BAGS), target);
  if (symbols === null) {
    console.error(`Gikk tom for brett: ${rule.tool} ${rule.length}, mål ${target}, dag ${i}`);
    process.exit(1);
  }
  puzzles.push({ rule, symbols: recolor(symbols), target });
}

const out = `src/content/daily.v${DAILY_VERSION}.json`;
writeFileSync(out, `[\n${puzzles.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n]\n`);
console.log(`Skrev ${puzzles.length} brett til ${out}`);
