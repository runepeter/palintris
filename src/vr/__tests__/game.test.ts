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
    expect(texts.get('w2-01')).toContain('Roter 3');
    expect(texts.get('w3-01')).toContain('Speil 4');
  });

  it('roser bare trekk som gir nye par, og sier hvor nær spilleren er', () => {
    const game = start();
    game.play({ type: 'swap', a: 2, b: 3 });
    expect(game.reward).toEqual({ pairs: [0, 1], solved: true });
    game.next();
    expect(game.reward).toBeNull();
    // CACDA → CADCA → CDACA → DCACA: først ved tredje bytte står C overfor C.
    game.play({ type: 'swap', a: 2, b: 3 });
    expect(game.reward).toBeNull();
    expect(game.message).toBe('0 av 2 par lyser');
    game.play({ type: 'swap', a: 1, b: 2 });
    game.play({ type: 'swap', a: 0, b: 1 });
    expect(game.reward).toEqual({ pairs: [1], solved: false });
    expect(game.message).toBe('Bare ett par igjen!');
  });

  it('viser hvilke steiner et godtatt trekk flyttet, men ikke for avviste trekk og angre', () => {
    const game = start();
    game.play({ type: 'swap', a: 0, b: 3 });
    expect(game.landed).toBeNull();
    game.play({ type: 'swap', a: 1, b: 2 });
    expect(game.landed).toEqual({ from: 1, to: 2, mirrored: false });
    game.play({ type: 'undo' });
    expect(game.landed).toBeNull();
  });

  it('roser ikke angre, selv om det gir et par tilbake', () => {
    const game = start();
    game.play({ type: 'swap', a: 2, b: 3 });
    game.next();
    game.play({ type: 'swap', a: 2, b: 3 });
    game.play({ type: 'swap', a: 1, b: 2 });
    game.play({ type: 'swap', a: 0, b: 1 });
    expect(game.reward).not.toBeNull();
    game.play({ type: 'swap', a: 0, b: 1 });
    expect(game.reward).toBeNull();
    game.play({ type: 'undo' });
    expect(game.reward).toBeNull();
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
