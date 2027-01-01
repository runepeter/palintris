import { screenWidth, PIXEL_RATIO } from './viewport';
import Phaser from 'phaser';
import { COLORS, cssColor, DURATION, EASING, FONTS, RADIUS } from '../theme/theme';
import { audio } from '../audio/sound';

export const SCENE = {
  boot: 'Boot',
  menu: 'Menu',
  challenges: 'Challenges',
  worldMap: 'WorldMap',
  board: 'Board',
  result: 'Result',
  daily: 'Daily',
  blitzResult: 'BlitzResult',
  settings: 'Settings',
  expedition: 'Expedition',
} as const;

export interface LabelOpts {
  readonly size: number;
  readonly color?: number;
  readonly font?: 'display' | 'body';
  readonly align?: 'left' | 'center' | 'right';
  readonly bold?: boolean;
}

export const makeLabel = (scene: Phaser.Scene, x: number, y: number, text: string, opts: LabelOpts): Phaser.GameObjects.Text => {
  const t = scene.add.text(x, y, text, {
    resolution: PIXEL_RATIO,
    fontFamily: opts.font === 'body' ? FONTS.body : FONTS.display,
    fontSize: `${opts.size}px`,
    fontStyle: opts.bold === true ? 'bold' : 'normal',
    color: cssColor(opts.color ?? COLORS.ink),
    align: opts.align ?? 'center',
  });
  t.setOrigin(opts.align === 'left' ? 0 : opts.align === 'right' ? 1 : 0.5, 0.5);
  return t;
};

export interface ButtonOpts {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly accent: number;
  readonly onClick: () => void;
  readonly enabled?: boolean;
  /** Overstyrer teksthøyden når etiketten er for lang for knappebredden. */
  readonly labelSize?: number;
}

/** Avrundet knapp med tekst. Hover/trykk skalerer lett; deaktivert er dempet og ikke interaktiv. */
export const makeButton = (scene: Phaser.Scene, opts: ButtonOpts): Phaser.GameObjects.Container => {
  const enabled = opts.enabled ?? true;
  const g = scene.add.graphics();
  g.fillStyle(COLORS.shadow, 0.8);
  g.fillRoundedRect(-opts.width / 2, -opts.height / 2 + 5, opts.width, opts.height, RADIUS.button);
  g.fillStyle(COLORS.panel, 1);
  g.fillRoundedRect(-opts.width / 2, -opts.height / 2, opts.width, opts.height, RADIUS.button);
  g.fillStyle(opts.accent, enabled ? 0.13 : 0.03);
  g.fillRoundedRect(-opts.width / 2, -opts.height / 2, opts.width, opts.height, RADIUS.button);
  g.fillStyle(COLORS.white, enabled ? 0.04 : 0.015);
  g.fillRoundedRect(-opts.width / 2 + 3, -opts.height / 2 + 3, opts.width - 6, opts.height * 0.42, RADIUS.button - 3);
  g.lineStyle(1.5, enabled ? opts.accent : COLORS.line, enabled ? 0.85 : 0.5);
  g.strokeRoundedRect(-opts.width / 2, -opts.height / 2, opts.width, opts.height, RADIUS.button);
  g.lineStyle(1, enabled ? COLORS.ink : COLORS.line, 0.2);
  g.lineBetween(-opts.width / 2 + 12, -opts.height / 2 + 4, opts.width / 2 - 12, -opts.height / 2 + 4);
  const label = makeLabel(scene, 0, 0, opts.label, {
    size: opts.labelSize ?? Math.round(opts.height * 0.34),
    color: enabled ? COLORS.ink : COLORS.inkMuted,
    font: 'body',
    bold: true,
  });
  // Smale knapper (hånden på 360 px) skal krympe teksten fremfor å la den gå over kanten.
  label.setScale(Math.min(1, (opts.width - 12) / label.width));
  const c = scene.add.container(opts.x, opts.y, [g, label]);
  c.setSize(Math.max(44, opts.width), Math.max(44, opts.height));
  if (enabled) {
    c.setInteractive({ useHandCursor: true });
    // Phaser fyrer pointerup på knappen uansett hvor pointerdown skjedde. Uten armeringen
    // ville et drag som slippes over Angre eller Reset utføre kommandoen.
    let armed = false;
    // Rask inn/ut-hovring kunne stable opp konkurrerende skaleringstweens; drep forrige først.
    c.on('pointerover', () => {
      scene.tweens.killTweensOf(c);
      scene.tweens.add({ targets: c, scale: 1.04, duration: DURATION.snap, ease: EASING.pop });
    });
    c.on('pointerout', () => {
      armed = false;
      scene.tweens.killTweensOf(c);
      scene.tweens.add({ targets: c, scale: 1, duration: DURATION.snap, ease: EASING.pop });
    });
    c.on('pointerdown', () => {
      armed = true;
    });
    c.on('pointerup', () => {
      if (!armed) return;
      armed = false;
      audio.playClick();
      opts.onClick();
    });
  }
  return c;
};

const SKIP_GUARD_MS = 450;

/** Et dobbelttrykk som hopper over seieren, skal ikke også treffe en knapp på skjermen etterpå. */
export const guardAfterSkip = (scene: Phaser.Scene, skipped: boolean): void => {
  scene.input.enabled = !skipped;
  if (skipped) scene.time.delayedCall(SKIP_GUARD_MS, () => { scene.input.enabled = true; });
};

const seenKeys = new WeakSet<KeyboardEvent>();

/**
 * Phaser tømmer ikke KeyboardManager.queue mellom passeringene, så de samme hendelsene kan
 * komme flere ganger, også i neste scene. Auto-repeat skal heller ikke telle.
 */
export const isFreshKey = (e: KeyboardEvent): boolean => {
  if (e.repeat || seenKeys.has(e)) return false;
  seenKeys.add(e);
  return true;
};

/** Enter og mellomrom gjør det samme som skjermens hovedknapp. */
export const onPrimaryKey = (scene: Phaser.Scene, action: () => void): void => {
  scene.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
    if (isFreshKey(e) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'Enter' || e.code === 'Space') && scene.input.enabled) action();
  });
};

/** Maks brettbredde i landskap; sentrert. */
export const contentWidth = (scene: Phaser.Scene): number => Math.min(screenWidth(scene), 480);
export const contentLeft = (scene: Phaser.Scene): number => (screenWidth(scene) - contentWidth(scene)) / 2;

/** Kopierer til utklippstavla. Usant når nettleseren nekter eller mangler API-et. */
const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export type ShareResult = 'shared' | 'copied' | 'failed';

/** Delingsmenyen på telefon og nettbrett, ellers utklippstavla. En avbrutt deling er ingen feil. */
export const shareText = async (text: string): Promise<ShareResult> => {
  if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
    }
  }
  return await copyText(text) ? 'copied' : 'failed';
};
