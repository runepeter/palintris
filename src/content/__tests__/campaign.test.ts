import { describe, expect, it } from 'vitest';
import { CAMPAIGN, getCampaignLevel } from '../campaign';
import { BUILD_ATTEMPTS, CAMPAIGN_VERSION, INTRO_LEVELS, levelRecipe, WORLD_RECIPES } from '../recipes';
import { hasRealChoice, outsideInMoves, patternKey } from '../../core/boardQuality';
import { validateSolution } from '../../core/generator';
import { makeLevel, rulesFor } from '../../core/level';
import { canBecomePalindrome, isPalindrome } from '../../core/palindrome';
import { JOURNEY_TRIALS } from '../journeyTrials';
import { levelId, LEVELS_PER_WORLD, WORLD_COUNT } from '../../core/progression';
import { fixedTool, makeRules, MAX_LENGTH, MIN_LENGTH } from '../../core/rules';
import { solve } from '../../core/solver';
import { symbolKey } from '../../core/tiles';

describe('campaign.v2.json', () => {
  it('har 90 nivåer i riktig rekkefølge', () => {
    expect(CAMPAIGN.contentVersion).toBe(CAMPAIGN_VERSION);
    expect(CAMPAIGN.levels).toHaveLength(WORLD_COUNT * LEVELS_PER_WORLD);
    CAMPAIGN.levels.forEach((level, i) => {
      expect(level.id).toBe(levelId(Math.floor(i / LEVELS_PER_WORLD) + 1, (i % LEVELS_PER_WORLD) + 1));
    });
  });

  it('hvert nivå er løsbart med lagret løsning og innenfor grensene', () => {
    for (const level of CAMPAIGN.levels) {
      expect(isPalindrome(level.tiles), level.id).toBe(false);
      expect(level.tiles.length, level.id).toBeGreaterThanOrEqual(MIN_LENGTH);
      expect(level.tiles.length, level.id).toBeLessThanOrEqual(MAX_LENGTH);
      expect(validateSolution(rulesFor(level), level), level.id).toBe(true);
      expect(level.targetExact, level.id).toBe(true);
      const recipe = WORLD_RECIPES.find((r) => r.id === level.recipeId);
      expect(recipe, level.id).toBeDefined();
      if (recipe !== undefined) {
        expect(level.budget, level.id).toBe(level.target + recipe.slack);
        expect(level.target, level.id).toBeGreaterThanOrEqual(recipe.movesRange[0]);
        expect(level.target, level.id).toBeLessThanOrEqual(recipe.movesRange[1]);
      }
    }
  });

  it('ingen gåte går igjen, heller ikke med andre farger eller speilvendt', () => {
    expect(new Set(CAMPAIGN.levels.map((l) => patternKey(l.tiles))).size).toBe(CAMPAIGN.levels.length);
  });

  it('fra verden 2 har hvert brett ett verktøy med fast lengde, og målet kan ikke nås uten', () => {
    for (const level of CAMPAIGN.levels.filter((l) => l.recipeId !== 'w1')) {
      const fixed = fixedTool(rulesFor(level));
      expect(fixed, level.id).not.toBeNull();
      const without = solve({ rules: makeRules(level.allowedOps.filter((op) => op !== fixed?.tool)), tiles: level.tiles, hand: level.hand,
        maxMoves: level.target, limits: { states: 1_000_000 } });
      expect(without.status, level.id).toBe('unreachableWithinBudget');
    }
  });

  it('låsene i verden 4 og hånden i verden 5 og 6 trengs for målet', () => {
    for (const level of CAMPAIGN.levels.filter((l) => l.recipeId === 'w4')) {
      const unlocked = solve({ rules: rulesFor(level), tiles: level.tiles.map((t) => ({ ...t, locked: false })), hand: level.hand,
        maxMoves: level.target - 1, limits: { states: 1_000_000 } });
      expect(unlocked.status, level.id).toBe('solved');
    }
    for (const level of CAMPAIGN.levels.filter((l) => l.recipeId === 'w5' || l.recipeId === 'w6')) {
      const without = solve({ rules: rulesFor(level), tiles: level.tiles, hand: { wild: 0, remove: 0 },
        maxMoves: level.target, limits: { states: 1_000_000 } });
      expect(without.status, level.id).toBe('unreachableWithinBudget');
    }
  });

  it('å pare utenfra og inn når ikke målet fra verden 2, utenom introbrettene', () => {
    for (const level of CAMPAIGN.levels.filter((l) => l.recipeId !== 'w1' && INTRO_LEVELS[l.id] === undefined)) {
      expect(outsideInMoves(rulesFor(level), level.tiles, level.hand, level.target), level.id).toBeNull();
    }
  });

  it('fra verden 2 har første trekk et reelt valg, utenom introbrettene', () => {
    for (const level of CAMPAIGN.levels.filter((l) => l.recipeId !== 'w1' && INTRO_LEVELS[l.id] === undefined)) {
      expect(hasRealChoice(rulesFor(level), level.tiles, level.hand, level.target), level.id).toBe(true);
    }
  });

  it('intro-nivåer finnes og har mekanikken', () => {
    for (const id of Object.keys(INTRO_LEVELS)) {
      expect(getCampaignLevel(id)).toBeDefined();
    }
    expect(getCampaignLevel('w4-01')?.tiles.some((t) => t.locked)).toBe(true);
    expect(getCampaignLevel('w5-01')?.solution.some((m) => m.type === 'insertWild')).toBe(true);
  });

  it('målet synker aldri innen en verden, så siste brett er blant de vanskeligste', () => {
    for (let i = 1; i < CAMPAIGN.levels.length; i++) {
      const [before, level] = [CAMPAIGN.levels[i - 1], CAMPAIGN.levels[i]];
      if (before === undefined || level === undefined || before.recipeId !== level.recipeId) continue;
      expect(level.target, level.id).toBeGreaterThanOrEqual(before.target);
    }
  });

  it('mål stiger innen hver verden', () => {
    for (let world = 1; world <= WORLD_COUNT; world++) {
      const first = getCampaignLevel(levelId(world, 1));
      const last = getCampaignLevel(levelId(world, LEVELS_PER_WORLD));
      expect(first, `w${world}`).toBeDefined();
      expect(last, `w${world}`).toBeDefined();
      if (first === undefined || last === undefined) continue;
      expect(last.target, `w${world}`).toBeGreaterThan(first.target);
    }
  });

  it('w1-01 viser et synlig nabobytte som løser brettet på ett trekk', () => {
    const level = getCampaignLevel('w1-01');
    expect(level).toBeDefined();
    if (level === undefined) return;
    expect(symbolKey(level.tiles)).toBe('ABAB');
    expect(level.solution).toEqual([{ type: 'swap', a: 2, b: 3 }]);
    expect(level.tiles[2]?.symbol).not.toBe(level.tiles[3]?.symbol);
    expect(level.target).toBe(1);
    expect(validateSolution(rulesFor(level), level)).toBe(true);
  });

  it.each([1, 2, 3, 4, 5, 6])('w%i-03 kan regenereres identisk fra oppskrift', (world) => {
    const recipe = WORLD_RECIPES[world - 1];
    const id = levelId(world, 3);
    const expected = getCampaignLevel(id);
    expect(recipe).toBeDefined();
    expect(expected).toBeDefined();
    if (recipe === undefined || expected === undefined) return;
    const before = CAMPAIGN.levels.slice(0, CAMPAIGN.levels.indexOf(expected));
    const level = makeLevel(levelRecipe(recipe, 3), {
      id,
      contentVersion: CAMPAIGN_VERSION,
      previousPatterns: new Set(before.map((l) => patternKey(l.tiles))),
      attempts: BUILD_ATTEMPTS,
      requireExact: true,
    });
    expect(level).toEqual(expected);
  });
});

describe('paritetssjekken', () => {
  it('gir aldri blindvei ved start på et innholdsbrett', () => {
    for (const level of CAMPAIGN.levels) expect(canBecomePalindrome(level.tiles, level.hand), level.id).toBe(true);
    for (const trial of JOURNEY_TRIALS) expect(canBecomePalindrome(trial.tiles, trial.hand), trial.id).toBe(true);
  });
});
