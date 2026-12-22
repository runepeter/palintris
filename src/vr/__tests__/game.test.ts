import { describe, expect, it } from 'vitest';
import { getCampaignLevel } from '../../content/campaign';
import { solve } from '../../core/solver';
import type { SolverPort } from '../../game/session';
import { QUEST_LEVELS, QuestGame } from '../game';

const solver: SolverPort = { solve: (req) => Promise.resolve(solve(req)), cancelAll: () => undefined };
const start = (): QuestGame => new QuestGame(solver);

describe('QuestGame', () => {
  it('kan spilles fra første til siste brett på målet, med dagens regler', () => {
    const game = start();
    const used = new Set<string>();
    for (const id of QUEST_LEVELS) {
      expect(game.level.id).toBe(id);
      const target = getCampaignLevel(id)!.target;
      for (let left = target; left > 0; left--) {
        const { tiles, hand } = game.view;
        const res = solve({ rules: game.level.rules, tiles, hand, maxMoves: left, limits: { states: 50000 }, includeFirstMove: true });
        if (res.status !== 'solved' || res.firstMove === undefined) throw new Error(`${id} er ikke løsbart`);
        used.add(res.firstMove.type);
        expect(game.play(res.firstMove)).toBe(true);
      }
      expect(game.view.solved).toBe(true);
      expect(game.view.stars).toBe(3);
      game.next();
    }
    expect(used.has('swap')).toBe(true);
    expect(game.level.id).toBe(QUEST_LEVELS[0]);
  });

  it('dekker bytt, roter og speil', () => {
    const ops = new Set(QUEST_LEVELS.flatMap((id) => [...getCampaignLevel(id)!.allowedOps]));
    expect([...ops].sort()).toEqual(['mirror', 'rotate', 'swap']);
  });

  it('forklarer grepet for det nyeste verktøyet på hvert brett', () => {
    const texts = new Map<string, string>();
    const game = start();
    for (const id of QUEST_LEVELS) {
      texts.set(id, game.message);
      while (!game.view.solved) {
        const { tiles, hand, budgetLeft } = game.view;
        const res = solve({ rules: game.level.rules, tiles, hand, maxMoves: budgetLeft, limits: { states: 50000 }, includeFirstMove: true });
        if (res.status !== 'solved' || res.firstMove === undefined) throw new Error('ikke løsbart');
        game.play(res.firstMove);
      }
      game.next();
    }
    expect(texts.get('w1-01')).toContain('naboen');
    expect(texts.get('w2-01')).toContain('rotere');
    expect(texts.get('w3-01')).toContain('speile');
  });

  it('forklarer et avvist trekk uten å bruke det', () => {
    const game = start();
    expect(game.play({ type: 'swap', a: 0, b: 3 })).toBe(false);
    expect(game.message).toContain('nabo');
    expect(game.view.movesUsed).toBe(0);
  });

  it('godtar ingen flere trekk når brettet er løst', () => {
    const game = start();
    game.play({ type: 'swap', a: 2, b: 3 });
    expect(game.view.solved).toBe(true);
    expect(game.play({ type: 'swap', a: 0, b: 1 })).toBe(false);
    expect(game.view.movesUsed).toBe(1);
  });

  it('stopper ved tomt budsjett, men lar spilleren angre', () => {
    const game = start();
    for (let i = 0; i < game.level.budget; i++) game.play({ type: 'swap', a: 1, b: 2 });
    if (game.view.solved) throw new Error('uventet løst');
    expect(game.play({ type: 'swap', a: 1, b: 2 })).toBe(false);
    expect(game.message).toContain('Tom for trekk');
    expect(game.play({ type: 'undo' })).toBe(true);
    expect(game.view.budgetLeft).toBe(1);
  });

  it('går ikke videre fra et uløst brett', () => {
    const game = start();
    game.next();
    expect(game.level.id).toBe(QUEST_LEVELS[0]);
  });
});
