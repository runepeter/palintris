import data from './daily.v2.json';

/** Dagens brett har sin egen versjon, så en ny kampanje aldri bytter brett midt på dagen. */
export const DAILY_VERSION = 2;

/** Ett verktøy med fast utsnittslengde. */
export interface DailyRule {
  readonly tool: 'mirror' | 'rotate';
  readonly length: number;
}

export interface DailyPuzzle {
  readonly rule: DailyRule;
  readonly symbols: string;
  /** Færrest mulige trekk, regnet ut over alle stillinger da listen ble bygget. */
  readonly target: number;
}

/**
 * Reglene går på rundgang i denne rekkefølgen. «Speil 3» er ikke med: å pare utenfra og inn
 * når alltid målet der. «Speil 5» er ikke med: den har for få ulike brett til et halvt år.
 */
export const DAILY_RULES: readonly DailyRule[] = [
  { tool: 'mirror', length: 4 },
  { tool: 'rotate', length: 4 },
  { tool: 'mirror', length: 6 },
  { tool: 'rotate', length: 3 },
  { tool: 'rotate', length: 5 },
];

/** Mål per ukedag, mandag først: lett tidlig i uken, tyngre mot helgen. */
export const DAILY_TARGETS: readonly number[] = [3, 3, 4, 4, 4, 5, 5];

/** Hele uker, så første brett i listen alltid er et mandagsbrett. */
export const DAILY_CYCLE = 26 * 7;

/** Genereres av `npm run build:daily`; endres aldri for hånd. */
export const DAILY_PUZZLES: readonly DailyPuzzle[] = data as unknown as readonly DailyPuzzle[];
