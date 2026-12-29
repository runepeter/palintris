import { writeFileSync } from 'node:fs';
import { BUILD_ATTEMPTS, CAMPAIGN_VERSION, INTRO_LEVELS, levelRecipe, WORLD_RECIPES } from '../src/content/recipes';
import { patternKey } from '../src/core/boardQuality';
import type { IntroOf, Level, Recipe } from '../src/core/level';
import { levelSeed, makeLevel } from '../src/core/level';
import { levelId, LEVELS_PER_WORLD } from '../src/core/progression';
import { symbolKey, tilesFromString } from '../src/core/tiles';

const levels: Level[] = [];
const patterns = new Set<string>();

/** Første brett viser ett tydelig nabobytte i stedet for et tilfeldig generert puslespill. */
const makeFirstLevel = (recipe: Recipe): Level => ({
  id: 'w1-01',
  recipeId: recipe.id,
  seed: levelSeed(CAMPAIGN_VERSION, 'w1-01'),
  contentVersion: CAMPAIGN_VERSION,
  tiles: tilesFromString('ABAB'),
  hand: recipe.hand,
  allowedOps: recipe.allowedOps,
  target: 1,
  targetExact: true,
  budget: 1 + recipe.slack,
  solution: [{ type: 'swap', a: 2, b: 3 }],
});

/** Intro-nivåer holdes så korte som mulig: prøv lengdene fra oppskriftens minimum og oppover. */
const makeIntroLevel = (recipe: Recipe, id: string, introOf: IntroOf): Level | null => {
  for (let len = recipe.lengthRange[0]; len <= recipe.lengthRange[1]; len++) {
    const pinned: Recipe = { ...recipe, lengthRange: [len, len] };
    const level = makeLevel(pinned, {
      id,
      contentVersion: CAMPAIGN_VERSION,
      previousPatterns: patterns,
      introOf,
      attempts: BUILD_ATTEMPTS,
      requireExact: true,
    });
    if (level !== null) return level;
  }
  return null;
};

WORLD_RECIPES.forEach((recipe, wi) => {
  const world = wi + 1;
  for (let n = 1; n <= LEVELS_PER_WORLD; n++) {
    const id = levelId(world, n);
    const introOf = INTRO_LEVELS[id];
    const ramped = levelRecipe(recipe, n);
    const level = id === 'w1-01'
      ? makeFirstLevel(ramped)
      : introOf === undefined
        ? makeLevel(ramped, { id, contentVersion: CAMPAIGN_VERSION, previousPatterns: patterns, attempts: BUILD_ATTEMPTS, requireExact: true })
        : makeIntroLevel(ramped, id, introOf);
    if (level === null) {
      console.error(`Kunne ikke generere ${id}`);
      process.exit(1);
    }
    patterns.add(patternKey(level.tiles));
    levels.push(level);
    console.log(`${id} ${symbolKey(level.tiles).padEnd(14)} mål=${level.target}${level.targetExact ? ' ' : '~'} ${level.allowedOps[0] ?? ''} ${level.segmentLength ?? ''}`);
  }
});

const out = `src/content/campaign.v${CAMPAIGN_VERSION}.json`;
writeFileSync(out, `${JSON.stringify({ contentVersion: CAMPAIGN_VERSION, levels }, null, 2)}\n`);
console.log(`Skrev ${levels.length} nivåer til ${out}`);
