import type { IntroOf, Recipe } from '../core/level';
import { levelId, LEVELS_PER_WORLD } from '../core/progression';

/**
 * Versjonen til brett som genereres i spillet (Daglig, Blitz og Fri spilling).
 * Den er skilt fra kampanjen, så nye kampanjebrett ikke bytter ut dagens brett.
 */
export const CONTENT_VERSION = 1;

/** Økes når kampanjebrettene endres. Legg samtidig de gamle målene i legacyTargets.ts. */
export const CAMPAIGN_VERSION = 2;

const OFFLINE_STATES = 1_000_000;

/** Mange kandidater avvises av kvalitetskravene. Deles av byggeskriptet og regenereringstesten. */
export const BUILD_ATTEMPTS = 20000;

interface Tool {
  readonly op: 'rotate' | 'mirror';
  readonly length: number;
}

const ROTATE_3: Tool = { op: 'rotate', length: 3 };
const ROTATE_4: Tool = { op: 'rotate', length: 4 };
const MIRROR_4: Tool = { op: 'mirror', length: 4 };
const MIRROR_5: Tool = { op: 'mirror', length: 5 };

export interface WorldRecipe extends Omit<Recipe, 'segmentLength'> {
  /** Ett verktøy per brett, brukt i rekkefølge og om igjen. Tomt i verden 1, som bare har nabobytte. */
  readonly tools: readonly Tool[];
}

/**
 * `movesRange` er målet på nivå 1 og nivå 15. Målet stiger lineært mellom dem.
 *
 * Fra verden 2 har brettene ett verktøy med fast lengde og ikke nabobytte. Med nabobytte i tillegg når
 * oppskriften «utenfra og inn» målet på langt flere brett.
 * I verden 1 er oppskriften alltid best mulig, så der kan den ikke avvises.
 */
export const WORLD_RECIPES: readonly WorldRecipe[] = [
  {
    id: 'w1',
    lengthRange: [4, 7],
    alphabet: 4,
    allowedOps: ['swap'],
    tools: [],
    movesRange: [1, 4],
    slack: 4,
    hand: { wild: 0, remove: 0 },
    lockedRange: [0, 0],
    scrambleRange: [1, 7],
    solverStates: OFFLINE_STATES,
  },
  {
    id: 'w2',
    lengthRange: [6, 9],
    alphabet: 4,
    allowedOps: [],
    tools: [ROTATE_3, ROTATE_3, ROTATE_3, ROTATE_3, ROTATE_4],
    movesRange: [2, 4],
    slack: 4,
    hand: { wild: 0, remove: 0 },
    lockedRange: [0, 0],
    scrambleRange: [2, 8],
    solverStates: OFFLINE_STATES,
    resistsOutsideIn: true,
    realChoice: true,
  },
  {
    id: 'w3',
    lengthRange: [6, 9],
    alphabet: 4,
    allowedOps: [],
    // Speil 5 står bare på brett 4 og 7. Fra mål 4 finnes det nesten ingen slike brett med et reelt førstevalg.
    tools: [MIRROR_4, MIRROR_4, MIRROR_4, MIRROR_5, MIRROR_4, MIRROR_4, MIRROR_5, ...Array<Tool>(8).fill(MIRROR_4)],
    movesRange: [2, 5],
    slack: 4,
    hand: { wild: 0, remove: 0 },
    lockedRange: [0, 0],
    scrambleRange: [2, 9],
    solverStates: OFFLINE_STATES,
    resistsOutsideIn: true,
    realChoice: true,
  },
  {
    id: 'w4',
    lengthRange: [8, 10],
    alphabet: 5,
    allowedOps: [],
    // Med Roter 3 finnes det nesten ingen låste brett med mål 5 og et reelt førstevalg, så slutten bruker Roter 4.
    tools: [...Array<readonly [Tool, Tool]>(5).fill([MIRROR_4, ROTATE_3]).flat(), MIRROR_4, ROTATE_4, MIRROR_4, ROTATE_4, MIRROR_4],
    movesRange: [3, 5],
    slack: 4,
    hand: { wild: 0, remove: 0 },
    lockedRange: [1, 2],
    scrambleRange: [3, 9],
    solverStates: OFFLINE_STATES,
    needs: ['locked'],
    resistsOutsideIn: true,
    realChoice: true,
  },
  {
    id: 'w5',
    lengthRange: [7, 9],
    alphabet: 4,
    allowedOps: ['insertWild', 'remove'],
    tools: [MIRROR_4, ROTATE_3],
    movesRange: [3, 4],
    slack: 4,
    hand: { wild: 1, remove: 1 },
    lockedRange: [0, 0],
    scrambleRange: [2, 7],
    solverStates: OFFLINE_STATES,
    needs: ['hand'],
    resistsOutsideIn: true,
    realChoice: true,
  },
  {
    id: 'w6',
    lengthRange: [10, 12],
    alphabet: 5,
    allowedOps: ['insertWild', 'remove'],
    tools: [MIRROR_4, ROTATE_4, MIRROR_5, ROTATE_3],
    movesRange: [3, 5],
    slack: 4,
    hand: { wild: 1, remove: 1 },
    lockedRange: [0, 2],
    scrambleRange: [3, 9],
    solverStates: OFFLINE_STATES,
    needs: ['hand'],
    resistsOutsideIn: true,
    realChoice: true,
  },
];

/** Første nivå som krever en ny mekanikk. Verifiseres av løseren i makeLevel. */
export const INTRO_LEVELS: Readonly<Record<string, IntroOf>> = {
  'w2-01': 'rotate',
  'w3-01': 'mirror',
  'w4-01': 'locked',
  'w5-01': 'insertWild',
  'w5-02': 'remove',
};

/** Oppskriften for ett brett: verktøyet det har, og nøyaktig det målet kurven gir. */
export const levelRecipe = (world: WorldRecipe, n: number): Recipe => {
  const { tools, ...recipe } = world;
  const [lo, hi] = recipe.movesRange;
  const target = lo + Math.round(((n - 1) / (LEVELS_PER_WORLD - 1)) * (hi - lo));
  const tool = tools[(n - 1) % tools.length];
  const intro = INTRO_LEVELS[levelId(Number(world.id.slice(1)), n)] !== undefined;
  return {
    ...recipe,
    movesRange: [target, target],
    // Introbrett skal vise én ting tydelig. De kan være så enkle at oppskriften holder.
    ...(intro ? { resistsOutsideIn: false, realChoice: false } : {}),
    ...(tool === undefined ? {} : {
      allowedOps: [tool.op, ...recipe.allowedOps],
      segmentLength: tool.length,
      needs: [tool.op, ...(recipe.needs ?? [])],
    }),
  };
};
