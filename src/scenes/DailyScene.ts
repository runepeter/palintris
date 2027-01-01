import { screenWidth, screenHeight } from './viewport';
import { makeBackdrop } from './art';
import Phaser from 'phaser';
import { challengeOutcome, challengeScore, challengeText, challengeTitle, scoreText } from '../game/challenge';
import { bestAttempt, dailyPuzzle, displayStreak, formatDailyDate, mmss, parseDailyPuzzleId } from '../game/daily';
import { ruleName, ruleText } from '../game/fixedRule';
import { COLORS, SPACE } from '../theme/theme';
import { activeDailyId, services } from './services';
import { makeButton, makeLabel, SCENE, shareText, type ShareResult } from './ui';

const BUTTON_W = 220;
const BUTTON_H = 52;

export class DailyScene extends Phaser.Scene {
  private sharing: ShareResult | 'idle' = 'idle';
  private invalidLink = false;

  /** Fast referanse, så SHUTDOWN kan koble den av den globale ScaleManager. */
  private readonly onResize = (): void => this.rebuild();

  constructor() {
    super(SCENE.daily);
  }

  /** Phaser gjenbruker sceneinstansen, så feltene må nullstilles her og ikke bare i initialiseringen. */
  init(data: { readonly invalidLink?: boolean } = {}): void {
    this.sharing = 'idle';
    this.invalidLink = data.invalidLink ?? false;
  }

  create(): void {
    this.build();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize));
  }

  private rebuild(): void {
    this.children.removeAll(true);
    this.build();
  }

  private build(): void {
    makeBackdrop(this);
    const s = services(this);
    const { challenge } = s;
    const cx = screenWidth(this) / 2;
    const h = screenHeight(this);
    const id = activeDailyId(s);
    const attempts = s.store.data.daily.attempts;
    const best = bestAttempt(attempts, id);
    const score = challengeScore(attempts, id);
    const parsed = parseDailyPuzzleId(id);
    const dateKey = parsed?.dateKey ?? '';
    const puzzle = parsed === null ? null : dailyPuzzle(dateKey, parsed.contentVersion);

    // Liggende telefon har under 400 px: tettere topp og knapper som aldri går ut av skjermen.
    const compact = h < 560;
    const top = compact ? h * 0.12 : h * 0.18;
    const step = compact ? 0.78 : 1;
    const line = (dy: number, text: string, size: number, color: number): void => {
      const label = makeLabel(this, cx, top + dy * step, text, { size, color, font: 'body' });
      label.setScale(Math.min(1, (screenWidth(this) - 32) / label.width));
    };
    const title = challenge === null ? 'Daglig' : puzzle !== null && score !== null
      ? challengeTitle(challengeOutcome(score, challenge.score, puzzle.target)) : 'Utfordring';
    makeLabel(this, cx, top, title, { size: compact ? 34 : 44, color: COLORS.ink, bold: true });
    if (this.invalidLink) line(-40, 'Utfordringen i lenken finnes ikke lenger. Her er dagens speil.', 14, COLORS.danger);
    if (challenge === null) {
      const streak = displayStreak(s.store.data, dateKey);
      line(44, `${formatDailyDate(dateKey)} · rekke ${streak} ${streak === 1 ? 'dag' : 'dager'}`, 16, COLORS.inkMuted);
    } else {
      line(44, `Vennen din: ${scoreText(challenge.score)}`, 18, COLORS.ink);
    }
    if (puzzle !== null) {
      makeLabel(this, cx, top + 92 * step, ruleName(puzzle.rule), { size: compact ? 26 : 34, color: COLORS.star, bold: true });
      // En venn kan være helt ny i spillet; regelen forklares på brettet, målet må stå her.
      line(126, challenge !== null && score === null ? 'Gjør rekken lik fra begge ender.' : ruleText(puzzle.rule), 15, COLORS.ink);
      const size = `${puzzle.symbols.length} brikker · mål ${puzzle.target} trekk`;
      line(152, challenge !== null ? (score === null ? `${formatDailyDate(dateKey)} · ${size}` : `Du: ${scoreText(score)} · mål ${puzzle.target}`)
        : best === undefined ? size : `Mål ${puzzle.target} · beste ${best.moves} trekk på ${mmss(best.timeMs)}`, 15, COLORS.inkMuted);
    }

    const pitch = BUTTON_H + SPACE.md;
    const buttonsTop = Math.min(h * 0.58, h - pitch * 2 - BUTTON_H / 2 - 20);
    makeButton(this, {
      x: cx, y: buttonsTop, width: BUTTON_W, height: BUTTON_H,
      label: best !== undefined ? 'Nytt forsøk' : challenge === null ? 'Spill' : 'Ta utfordringen',
      accent: challenge === null ? COLORS.inkMuted : COLORS.star,
      enabled: puzzle !== null && this.scene.get(SCENE.board) !== null,
      onClick: () => this.scene.start(SCENE.board, { mode: 'daily' }),
    });
    const text = score === null ? null : challengeText({ puzzleId: id, score }, window.location.href, challenge !== null);
    makeButton(this, {
      x: cx, y: buttonsTop + pitch, width: BUTTON_W, height: BUTTON_H,
      label: this.sharing === 'copied' ? 'Kopiert' : challenge === null ? 'Utfordre en venn' : 'Send svar',
      accent: COLORS.inkMuted,
      enabled: text !== null,
      onClick: () => {
        if (text === null) return;
        void shareText(text).then((result) => {
          if (!this.scene.isActive()) return;
          this.sharing = result;
          this.rebuild();
        });
      },
    });
    if (this.sharing === 'failed') {
      makeLabel(this, cx, buttonsTop + pitch + BUTTON_H, 'Kunne ikke kopiere', { size: 14, color: COLORS.danger, font: 'body' });
    }
    makeButton(this, {
      x: cx, y: buttonsTop + pitch * 2, width: BUTTON_W, height: BUTTON_H,
      label: 'Meny', accent: COLORS.inkMuted, onClick: () => this.scene.start(SCENE.menu),
    });
  }
}
