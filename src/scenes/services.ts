import type Phaser from 'phaser';
import { DAILY_VERSION } from '../content/daily';
import { CONTENT_VERSION } from '../content/recipes';
import { createRng, hashString } from '../core/rng';
import { SolverClient } from '../core/solverClient';
import type { WorkerLike, WorkerOut } from '../core/solverProtocol';
import type { Settings } from '../core/storage';
import { BlitzQueue } from '../game/blitz';
import type { Challenge } from '../game/challenge';
import { BlitzMode } from '../game/modes/blitz';
import { CampaignMode } from '../game/modes/campaign';
import { DailyMode } from '../game/modes/daily';
import { FreeMode } from '../game/modes/free';
import { ExpeditionMode } from '../game/modes/expedition';
import { FastLengdeMode } from '../game/modes/fastlengde';
import { StickyMode } from '../game/modes/sticky';
import { SaveStore } from '../game/saveStore';
import type { SolverPort } from '../game/session';

/** Nøklene er modusenes kind, så en scene kan slå opp modusen sin direkte. */
export interface Modes {
  readonly campaign: CampaignMode;
  readonly daily: DailyMode;
  /** Byttes ut ved hver ny blitz-omgang; se restartBlitz. */
  blitz: BlitzMode;
  readonly free: FreeMode;
  readonly sticky: StickyMode;
  readonly fastlengde: FastLengdeMode;
  readonly expedition: ExpeditionMode;
}

export interface Services {
  readonly store: SaveStore;
  readonly modes: Modes;
  readonly solver: SolverPort;
  readonly settings: () => Settings;
  /** Utfordringen spilleren åpnet fra en lenke. Gjelder til spilleren går til menyen. */
  challenge: Challenge | null;
  /** Blitz teller løste brett per omgang, så en ny omgang trenger fersk modus og kø. */
  restartBlitz: () => void;
}

const REGISTRY_KEY = 'services';

/** DOM Worker er ikke direkte tilordnbar til WorkerLike under strictFunctionTypes. */
export const createSolverPort = (worker: Worker): SolverPort => {
  const like: WorkerLike = {
    postMessage: (msg) => worker.postMessage(msg),
    onmessage: null,
  };
  worker.onmessage = (ev: MessageEvent<WorkerOut>): void => {
    like.onmessage?.({ data: ev.data });
  };
  return new SolverClient(like);
};

const newBlitz = (store: SaveStore): BlitzMode =>
  new BlitzMode(store, new BlitzQueue(hashString(String(Date.now())), CONTENT_VERSION));

export const createServices = (): Services => {
  // Også getter-tilgangen kan kaste; les den innenfor lagringens feilhåndtering.
  const store = new SaveStore({
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  });
  const worker = new Worker(new URL('../core/solver.worker.ts', import.meta.url), { type: 'module' });
  const modes: Modes = {
    campaign: new CampaignMode(store),
    daily: new DailyMode(store, DAILY_VERSION, () => new Date()),
    blitz: newBlitz(store),
    free: new FreeMode(CONTENT_VERSION, createRng(Date.now() >>> 0)),
    sticky: new StickyMode(),
    fastlengde: new FastLengdeMode(),
    expedition: new ExpeditionMode({
      getItem: (key) => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
    }),
  };
  return {
    store,
    modes,
    solver: createSolverPort(worker),
    settings: () => store.data.settings,
    challenge: null,
    restartBlitz: (): void => {
      modes.blitz = newBlitz(store);
    },
  };
};

export const installServices = (game: Phaser.Game, s: Services): void => {
  game.registry.set(REGISTRY_KEY, s);
};

export const services = (scene: Phaser.Scene): Services => scene.registry.get(REGISTRY_KEY) as Services;

/** Brettet Daglig gjelder nå: utfordringen fra en lenke, ellers dagens. */
export const activeDailyId = (s: Services): string => s.challenge?.puzzleId ?? s.modes.daily.todayId();
