import type { CenterTileGoal } from '../../core/goals';
import type { Rules } from '../../core/rules';
import type { Stars } from '../../core/scoring';
import type { Hand, Tile } from '../../core/tiles';
import type { AttemptFeedback } from '../mastery';

export interface ModeLevel {
  readonly displayTitle?: string;
  readonly bonusGoal?: CenterTileGoal;
  readonly bonusTarget?: number;
  readonly id: string;
  readonly world: number;
  readonly n: number;
  readonly tiles: readonly Tile[];
  readonly hand: Hand;
  readonly rules: Rules;
  readonly target: number;
  /** Usant når målet bare er en øvre grense, så modusen kan vise «mål ukjent». */
  readonly targetExact: boolean;
  readonly budget: number;
  readonly contentVersion: number;
  /** Usant når budsjettet bare er en teknisk øvre grense og ikke skal vises. */
  readonly showBudget: boolean;
}

/** nextLevelId, nextUnlocked og worldJustUnlocked er null/false for moduser uten progresjon. */
export interface SolvedOutcome {
  readonly assisted?: boolean;
  /** Bare når denne spillingen avsluttet nivåets førsteforsøk. */
  readonly firstAttempt?: AttemptFeedback;
  readonly bonusEarned?: boolean;
  readonly stars: Stars;
  readonly previousStars: number;
  readonly nextLevelId: string | null;
  readonly nextUnlocked: boolean;
  readonly worldJustUnlocked: number | null;
  /** Bare for seieren som gjorde hele reisen ferdig, ikke for bonusbrett og omspill etterpå. */
  readonly journeyCompleted?: boolean;
}

/** Ekstra tall fra brettet som bare tidsbaserte moduser bryr seg om. */
export interface SolvedInfo {
  readonly finalTiles?: readonly Tile[];
  readonly timeMs: number;
}

/** Brettet vet ingenting om modus. Modusen leverer brett og avgjør hva som skjer ved løsning. */
export interface BoardMode {
  readonly kind: 'campaign' | 'daily' | 'blitz' | 'free' | 'sticky' | 'expedition' | 'fastlengde';
  load(levelId: string): ModeLevel | null;
  isUnlocked(levelId: string): boolean;
  onSolved(levelId: string, movesUsed: number, info?: SolvedInfo): SolvedOutcome;
}
