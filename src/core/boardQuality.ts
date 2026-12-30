import { isPalindrome, matches } from './palindrome';
import type { Rules } from './rules';
import { legalMoves, solve, stateKey } from './solver';
import { applyMove } from './step';
import type { Hand, Snapshot, Tile } from './tiles';
import { makeSnapshot, WILD_SYMBOL } from './tiles';

const CODES = 'ABCDEFGHIJKLMN';

/** Fargene navngis i rekkefølgen de dukker opp. Små bokstaver er låste brikker, som i symbolKey. */
const recolored = (tiles: readonly Tile[]): string => {
  const names = new Map<string, string>();
  return tiles.map((t) => {
    if (t.wild) return WILD_SYMBOL;
    const name = names.get(t.symbol) ?? CODES.charAt(names.size);
    names.set(t.symbol, name);
    return t.locked ? name.toLowerCase() : name;
  }).join('');
};

/** Lik nøkkel betyr samme gåte: brettene skilles bare av farger, eller er speilvendt. */
export const patternKey = (tiles: readonly Tile[]): string => {
  const forward = recolored(tiles);
  const backward = recolored([...tiles].reverse());
  return forward < backward ? forward : backward;
};

const outerPairsMatch = (tiles: readonly Tile[], pairs: number): boolean => {
  for (let i = 0; i < Math.min(pairs, Math.floor(tiles.length / 2)); i++) {
    const left = tiles[i];
    const right = tiles[tiles.length - 1 - i];
    if (left === undefined || right === undefined || !matches(left, right)) return false;
  }
  return true;
};

/**
 * Oppskriften «utenfra og inn»: gjør det ytterste umake paret likt på færrest mulig trekk, og gjenta innover.
 * Alle like korte veier følges, så svaret er det beste en spiller kan få uten å tenke lenger enn ett par.
 * Null når oppskriften ikke er i mål innen maxMoves.
 */
export const outsideInMoves = (rules: Rules, tiles: readonly Tile[], hand: Hand, maxMoves: number): number | null => {
  let states: Snapshot[] = [makeSnapshot(tiles, hand)];
  let moves = 0;
  for (let pairs = 1; ; pairs++) {
    const seen = new Set(states.map((s) => stateKey(s.tiles, s.hand)));
    let hits = states.filter((s) => outerPairsMatch(s.tiles, pairs));
    while (hits.length === 0) {
      if (moves === maxMoves || states.length === 0) return null;
      moves++;
      const next: Snapshot[] = [];
      for (const state of states) {
        for (const move of legalMoves(rules, state)) {
          const result = applyMove(rules, state, move);
          if (!result.ok) continue;
          const key = stateKey(result.value.tiles, result.value.hand);
          if (seen.has(key)) continue;
          seen.add(key);
          next.push(result.value);
        }
      }
      states = next;
      hits = states.filter((s) => outerPairsMatch(s.tiles, pairs));
    }
    if (hits.some((s) => isPalindrome(s.tiles))) return moves;
    states = hits;
  }
};

const MIN_PLACEMENTS = 3;
const CHOICE_STATES = 1_000_000;

/**
 * Sant når første trekk krever et valg: rammen kan stå minst tre steder, og minst ett lovlig trekk gjør at målet ryker.
 * Uten dette slipper låser gjennom brett der spilleren bare kan veksle mellom to plasseringer.
 */
export const hasRealChoice = (rules: Rules, tiles: readonly Tile[], hand: Hand, target: number): boolean => {
  const start = makeSnapshot(tiles, hand);
  const moves = legalMoves(rules, start);
  const placements = new Set(moves.flatMap((m) => (m.type === 'rotate' || m.type === 'mirror' ? [m.from] : [])));
  if (placements.size < MIN_PLACEMENTS) return false;
  return moves.some((move) => {
    const next = applyMove(rules, start, move);
    if (!next.ok) return false;
    const rest = solve({ rules, tiles: next.value.tiles, hand: next.value.hand, maxMoves: target - 1, limits: { states: CHOICE_STATES } });
    return rest.status === 'unreachableWithinBudget';
  });
};
