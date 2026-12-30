import type { Command } from '../core/commands';
import { SaveStore } from '../game/saveStore';
import { CampaignMode } from '../game/modes/campaign';
import type { ModeLevel } from '../game/modes/types';
import { BoardSession, type SessionReject, type SessionView, type SolverPort } from '../game/session';
import type { OpName, Rules } from '../core/rules';
import { fixedToolName } from '../game/operations';
import { moveFeedback, type MoveFeedback } from '../game/feedback';

/** Ett bytt-brett for å lære grepet, ett med ekte valg, så roter og speil. */
export const QUEST_LEVELS = ['w1-01', 'w1-07', 'w2-01', 'w3-01', 'w3-04'] as const;

/** Nyeste verktøy først, for det er grepet spilleren ikke kan fra før. */
const GRIPS: readonly (readonly [OpName, string])[] = [
  ['mirror', 'Ta hver ende og vri som et ratt for å speile'],
  ['rotate', 'Ta hver ende og skyv til siden for å rotere'],
  ['swap', 'Ta en stein og slipp den over naboen'],
];

const gripFor = (rules: Rules): string => {
  const fixed = fixedToolName(rules);
  if (fixed !== null) return `${fixed}: ta to steiner og ${rules.allowedOps.has('mirror') ? 'vri som et ratt' : 'skyv til siden'}`;
  return GRIPS.find(([op]) => rules.allowedOps.has(op))?.[1] ?? '';
};

const REJECTED: Readonly<Record<SessionReject, string>> = {
  notAllowed: 'Det verktøyet finnes ikke på dette brettet',
  locked: 'Steinen er låst',
  stickyConflict: 'Paret må ha plass til å flyttes sammen',
  quotaExhausted: 'Steinen har ingen flytt igjen',
  notAdjacent: 'Bare naboer kan bytte plass',
  segmentTooShort: 'Speil trenger minst tre steiner',
  segmentLength: 'Utsnittet har feil lengde på dette brettet',
  segmentContainsLocked: 'Det er en låst stein i utsnittet',
  handEmpty: 'Du har ingen igjen',
  minLength: 'Rekken kan ikke bli kortere',
  maxLength: 'Rekken kan ikke bli lengre',
  nothingToUndo: 'Ingenting å angre',
  outOfRange: 'Slipp steinen over en nabo',
  noEffect: 'Ingen endring. Trekket er gratis',
  disposed: 'Brettet er avsluttet',
};

/** Nye par etter siste trekk, talt utenfra og inn. */
export interface Reward {
  readonly pairs: readonly number[];
  readonly solved: boolean;
}

/** Steinene et godtatt trekk flyttet. */
export interface Landing {
  readonly from: number;
  readonly to: number;
  readonly mirrored: boolean;
}

const landing = (cmd: Command): Landing | null => {
  if (cmd.type === 'swap') return { from: Math.min(cmd.a, cmd.b), to: Math.max(cmd.a, cmd.b), mirrored: false };
  return cmd.type === 'rotate' || cmd.type === 'mirror' ? { from: cmd.from, to: cmd.to, mirrored: cmd.type === 'mirror' } : null;
};

const praise = ({ gained, flow, harmony: { matched, total } }: MoveFeedback): string => {
  const status = `${matched} av ${total} par lyser`;
  if (gained === 0) return status;
  if (total - matched === 1) return 'Bare ett par igjen!';
  if (gained > 1) return `${gained} nye par! ${status}`;
  return flow > 1 ? `Nytt par igjen! ${status}` : `Nytt par! ${status}`;
};

// Brettene er plukket på tvers av verdener. Stjerner her ville låst opp feil i webspillet.
const unsaved = { getItem: (): null => null, setItem: (): void => undefined };

export class QuestGame {
  message = '';
  /** Ny referanse for hvert trekk som fortjener feiring, ellers null. */
  reward: Reward | null = null;
  landed: Landing | null = null;
  private flow = 0;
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
    this.landed = null;
    const before = this.view.tiles;
    const result = this.current.session.play(cmd);
    if (!result.ok) {
      this.say(REJECTED[result.reason]);
      return false;
    }
    this.landed = landing(cmd);
    const undone = cmd.type === 'undo' || cmd.type === 'reset';
    const feedback = moveFeedback(before, this.view.tiles, this.flow);
    this.flow = undone ? 0 : feedback.flow;
    this.message = praise(undone ? { ...feedback, gained: 0 } : feedback);
    const half = Math.floor(this.view.tiles.length / 2);
    this.reward = undone || feedback.gained === 0 ? null
      : { pairs: feedback.newMatchedIndexes.filter((i) => i < half), solved: this.view.solved };
    return true;
  }

  say(message: string): void {
    this.message = message;
  }

  next(): void {
    if (!this.view.solved) return;
    this.current.session.dispose();
    this.reward = null;
    this.landed = null;
    this.flow = 0;
    this.index = (this.index + 1) % QUEST_LEVELS.length;
    this.current = this.open();
  }

  private open(): { level: ModeLevel; session: BoardSession } {
    const id = QUEST_LEVELS[this.index] ?? QUEST_LEVELS[0];
    const level = this.mode.load(id);
    if (level === null) throw new Error(`Mangler brettet ${id}`);
    this.message = gripFor(level.rules);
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
