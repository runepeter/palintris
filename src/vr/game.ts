import type { Command } from '../core/commands';
import { SaveStore } from '../game/saveStore';
import { CampaignMode } from '../game/modes/campaign';
import type { ModeLevel } from '../game/modes/types';
import { BoardSession, type SessionReject, type SessionView, type SolverPort } from '../game/session';
import type { OpName } from '../core/rules';

/** Ett bytt-brett for å lære grepet, ett med ekte valg, så roter og speil. */
export const QUEST_LEVELS = ['w1-01', 'w1-07', 'w2-01', 'w3-01', 'w3-04'] as const;

/** Nyeste verktøy først, for det er grepet spilleren ikke kan fra før. */
const GRIPS: readonly (readonly [OpName, string])[] = [
  ['mirror', 'Ta hver ende og vri som et ratt for å speile'],
  ['rotate', 'Ta hver ende og skyv til siden for å rotere'],
  ['swap', 'Ta en stein og slipp den over naboen'],
];

const REJECTED: Readonly<Record<SessionReject, string>> = {
  notAllowed: 'Det verktøyet finnes ikke på dette brettet',
  locked: 'Steinen er låst',
  stickyConflict: 'Paret må ha plass til å flyttes sammen',
  quotaExhausted: 'Steinen har ingen flytt igjen',
  notAdjacent: 'Bare naboer kan bytte plass',
  segmentTooShort: 'Speil trenger minst tre steiner',
  segmentContainsLocked: 'Det er en låst stein i utsnittet',
  handEmpty: 'Du har ingen igjen',
  minLength: 'Rekken kan ikke bli kortere',
  maxLength: 'Rekken kan ikke bli lengre',
  nothingToUndo: 'Ingenting å angre',
  outOfRange: 'Slipp steinen over en nabo',
  disposed: 'Brettet er avsluttet',
};

// Brettene er plukket på tvers av verdener. Stjerner her ville låst opp feil i webspillet.
const unsaved = { getItem: (): null => null, setItem: (): void => undefined };

export class QuestGame {
  message = '';
  private index = 0;
  private readonly mode = new CampaignMode(new SaveStore(unsaved));
  private current: { readonly level: ModeLevel; readonly session: BoardSession };

  constructor(private readonly solver: SolverPort) {
    this.current = this.open();
  }

  get level(): ModeLevel {
    return this.current.level;
  }

  get view(): SessionView {
    return this.current.session.view();
  }

  get progress(): string {
    return `${this.index + 1} av ${QUEST_LEVELS.length}`;
  }

  get isLast(): boolean {
    return this.index === QUEST_LEVELS.length - 1;
  }

  play(cmd: Command): boolean {
    const { solved, budgetLeft, solveStatus } = this.view;
    if (solved) return false;
    // Som i webspillet: i en blindvei er angre og nullstill eneste vei videre.
    if (solveStatus.kind === 'deadEnd' && cmd.type !== 'undo' && cmd.type !== 'reset') {
      this.say(budgetLeft <= 0 ? 'Tom for trekk. Angre eller nullstill' : 'Ingen vei videre. Angre eller nullstill');
      return false;
    }
    this.message = '';
    const result = this.current.session.dispatch(cmd);
    if (!result.ok) this.say(REJECTED[result.reason]);
    return result.ok;
  }

  say(message: string): void {
    this.message = message;
  }

  next(): void {
    if (!this.view.solved) return;
    this.current.session.dispose();
    this.index = (this.index + 1) % QUEST_LEVELS.length;
    this.current = this.open();
  }

  private open(): { level: ModeLevel; session: BoardSession } {
    const id = QUEST_LEVELS[this.index] ?? QUEST_LEVELS[0];
    const level = this.mode.load(id);
    if (level === null) throw new Error(`Mangler brettet ${id}`);
    this.message = GRIPS.find(([op]) => level.rules.allowedOps.has(op))?.[1] ?? '';
    const session = new BoardSession({
      rules: level.rules,
      tiles: level.tiles,
      hand: level.hand,
      target: level.target,
      budget: level.budget,
      solver: this.solver,
      onChange: () => undefined,
    });
    return { level, session };
  }
}
