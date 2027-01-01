import { journeyTrial, journeyTrialUnlocked } from '../content/journeyTrials';
import { screenWidth, screenHeight } from './viewport';
import { makeBackdrop } from './art';
import Phaser from 'phaser';
import { campaignProgress } from '../core/storage';
import { FAST_LENGDE_LEVELS } from '../game/modes/fastlengde';
import { earnedSpeilglimt, speilglimtBalance } from '../game/tools';
import { placeResultRows, RESULT_FRAME_WIDTH, resultFrame, type ResultRow } from './resultLayout';
import { speilglimtResultLine } from './speilglimtPresentation';
import { journeyComplete, journeyDestination, journeyNextLevel } from '../game/journey';
import { masteryOffer, oneStrongFromOffer, practiceDestination } from '../game/mastery';
import { isWorldUnlocked, LEVELS_PER_WORLD, parseLevelId, WORLD_COUNT } from '../core/progression';
import { challengeOutcome, challengeScore, challengeText, challengeTitle, scoreText, triesUsed } from '../game/challenge';
import { formatDailyDate, mmss, parseDailyPuzzleId } from '../game/daily';
import { attemptFeedbackText, resultPresentation } from '../game/feedback';
import { parseFreeLevelId } from '../game/modes/free';
import type { SolvedOutcome } from '../game/modes/types';
import { COLORS, cssColor, durations, EASING, RADIUS, worldAccent } from '../theme/theme';
import type { ModeKind } from './BoardScene';
import { Effects } from './effects';
import { services } from './services';
import { guardAfterSkip, makeButton, makeLabel, onPrimaryKey, SCENE, shareText, type ShareResult } from './ui';

interface ResultData {
  readonly mode: ModeKind;
  readonly levelId: string;
  readonly outcome: SolvedOutcome;
  readonly movesUsed: number;
  readonly target: number;
  /** Bare daglig måler tid; ellers 0. */
  readonly timeMs: number;
  /** Sann når spilleren trykket seg forbi seierssekvensen. */
  readonly skipped?: boolean;
}

const EMPTY_OUTCOME: SolvedOutcome = { stars: 0, previousStars: 0, nextLevelId: null, nextUnlocked: false, worldJustUnlocked: null };

export class ResultScene extends Phaser.Scene {
  private mode: ModeKind = 'campaign';
  private levelId = '';
  private outcome: SolvedOutcome = EMPTY_OUTCOME;
  private movesUsed = 0;
  private target = 0;
  private timeMs = 0;
  private skipped = false;
  private sharing: ShareResult | 'idle' = 'idle';
  /** Sann etter første build; en resize skal tegne stjernene statisk uten å gjenta tweens/effekter. */
  private celebrated = false;
  /** Det hovedknappen gjør; Enter og mellomrom gjør det samme. */
  private primary: () => void = () => undefined;

  /** Fast referanse, så teardown kan koble den av den globale ScaleManager. */
  private readonly onResize = (): void => this.rebuild();

  constructor() {
    super(SCENE.result);
  }

  /** Phaser gjenbruker sceneinstansen, så feltene må nullstilles her og ikke bare i initialiseringen. */
  init(data: Partial<ResultData> = {}): void {
    this.mode = data.mode ?? 'campaign';
    this.levelId = data.levelId ?? '';
    this.outcome = data.outcome ?? EMPTY_OUTCOME;
    this.movesUsed = data.movesUsed ?? 0;
    this.target = data.target ?? 0;
    this.timeMs = data.timeMs ?? 0;
    this.skipped = data.skipped ?? false;
    this.sharing = 'idle';
    this.celebrated = false;
  }

  private rebuild(): void {
    this.children.removeAll(true);
    this.build();
  }

  create(): void {
    this.build();
    guardAfterSkip(this, this.skipped);
    onPrimaryKey(this, () => this.primary());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize));
  }

  private build(): void {
    const w = screenWidth(this);
    const h = screenHeight(this);
    const frame = resultFrame(w, h);
    const { landscape, summaryX, summaryWidth, sealY, buttonsX, buttonsTop } = frame;
    makeBackdrop(this, 'hero', landscape ? RESULT_FRAME_WIDTH.landscape : RESULT_FRAME_WIDTH.portrait);
    const s = services(this);
    const reducedMotion = s.settings().reducedMotion;
    const d = durations(reducedMotion);
    const effects = new Effects(this, reducedMotion);
    // Fri spilling bruker et eget id-format (free-w{verden}-{n}), ikke kampanjens w{verden}-{nn}.
    const parsed = this.mode === 'free' ? parseFreeLevelId(this.levelId) : parseLevelId(this.levelId);
    const trial = this.mode === 'campaign' ? journeyTrial(this.levelId) : undefined;
    const world = trial?.world ?? parsed?.world ?? 1;
    // Dagens brett hører ikke til en verden og bruker modusens egen farge.
    const accent = this.mode === 'daily' ? COLORS.inkMuted : worldAccent(world);
    const presentation = resultPresentation(this.outcome.stars, this.outcome.previousStars);

    const stars = s.store.stars();
    const access = campaignProgress(s.store.data).access;
    const finale = this.outcome.journeyCompleted === true;
    const animate = !this.celebrated;
    // Samme dybde som teksten under, og lagt til først: stjernene faller bak den.
    if (animate && finale) effects.starFall(28, 0);
    this.fit(makeLabel(this, summaryX, frame.eyebrowY, finale ? 'REISEN ER FULLFØRT' : this.resultEyebrow(world), {
      size: 10, color: COLORS.star, font: 'body', bold: true,
    }).setLetterSpacing(2.2), summaryWidth);
    this.buildRatingSeal(summaryX, sealY, accent, d, effects, animate);
    this.celebrated = true;

    const campaignLevel = this.mode === 'campaign' && trial === undefined;
    const offer = campaignLevel ? masteryOffer(s.store.data, world) : null;
    const checkpoint = offer === null ? null : s.modes.campaign.load(offer);
    const adaptive = offer ?? (campaignLevel ? practiceDestination(s.store.data, world) : null);
    const progressY = buttonsTop + (checkpoint !== null ? 180 : adaptive !== null ? 166 : 124);
    const hasRoom = (y: number): boolean => y + 8 <= h - 16;
    // Speilglimt nevnes først når spilleren har tjent ett og kan bruke det.
    const glimtText = campaignLevel && parsed !== null && !finale && earnedSpeilglimt(s.store.data) > 0 ? this.glimtLine() : null;
    // På de laveste telefonene fyller prøveknappen plassen nederst; da står linjen under trekktallet.
    const glimtBelow = hasRoom(progressY);

    // Mot en venn er det samlede resultatet på brettet som teller, ikke bare denne løsningen.
    const challenge = this.mode === 'daily' ? s.challenge : null;
    const mine = challenge === null ? null : challengeScore(s.store.data.daily.attempts, this.levelId);
    const title = challenge !== null && mine !== null ? challengeTitle(challengeOutcome(mine, challenge.score, this.target)) : presentation.title;

    const titleSize = landscape ? 30 : Math.min(38, w * 0.095);
    const unlocked = this.outcome.worldJustUnlocked;
    const rows: ResultRow<'title' | 'goal' | 'unlock' | 'finale' | 'bonus' | 'daily' | 'friend' | 'glimt' | 'best'>[] = [
      ...(landscape ? [] : [{ key: 'title' as const, height: titleSize + 4 }]),
      { key: 'goal', height: 22, drop: 'last' },
      ...(unlocked === null ? [] : [{ key: 'unlock' as const, height: 42 }]),
      ...(finale ? [{ key: 'finale' as const, height: 20 }] : []),
      ...(trial?.bonusGoal === undefined ? [] : [{ key: 'bonus' as const, height: 20 }]),
      ...(this.mode === 'daily' ? [{ key: 'daily' as const, height: 22 }] : []),
      ...(challenge !== null ? [{ key: 'friend' as const, height: 22 }] : []),
      ...(glimtText !== null && !glimtBelow ? [{ key: 'glimt' as const, height: 18 }] : []),
      ...(presentation.isPersonalBest && !finale && challenge === null ? [{ key: 'best' as const, height: 18, drop: 'first' as const }] : []),
    ];
    const placed = placeResultRows(frame, rows);
    const titleY = placed.get('title') ?? frame.eyebrowY + 36;
    this.fit(makeLabel(this, summaryX, titleY, finale ? 'Speilverdenen er åpen' : title, {
      size: titleSize, color: COLORS.ink, bold: true,
    }).setShadow(0, 3, cssColor(COLORS.shadow), 8, true, true), summaryWidth);
    const line = (key: 'goal' | 'finale' | 'bonus' | 'daily' | 'friend' | 'glimt' | 'best', text: string, style: Parameters<typeof makeLabel>[4]): Phaser.GameObjects.Text | null => {
      const y = placed.get(key);
      return y === undefined ? null : this.fit(makeLabel(this, summaryX, y, text, style).setStroke(cssColor(COLORS.shadow), 4), summaryWidth);
    };
    // Nådd bonus vurderes mot bonusruten, så det er den som vises.
    const goal = trial?.bonusTarget !== undefined && this.outcome.bonusEarned === true ? `bonusmål ${trial.bonusTarget}` : `mål ${this.target}`;
    line('goal', `${this.movesUsed} trekk  ·  ${goal}`, { size: 15, color: COLORS.inkMuted, font: 'body' });
    line('best', this.outcome.previousStars > 0 ? 'NY PERSONLIG BESTE' : 'NYTT SPEIL ÅPNET', { size: 11, color: COLORS.success, font: 'body', bold: true });
    line('finale', this.finaleSummary(stars), { size: 12, color: COLORS.star, font: 'body', bold: true });
    if (trial?.bonusGoal !== undefined) {
      const earned = this.outcome.bonusEarned === true;
      const held = s.store.data.journeyBadges?.includes(trial.id) === true;
      line('bonus', earned ? '◆ MIDTBONUS · riktig brikke i midten!' : held ? '◆ MIDTBONUS · merket er bevart' : 'Speilet er løst. Prøv med ◆ i midten!',
        { size: 12, color: earned || held ? COLORS.star : COLORS.inkMuted, font: 'body', bold: earned });
    }
    if (glimtText !== null) line('glimt', glimtText, { size: 12, color: COLORS.star, font: 'body' });
    line('daily', mine === null ? this.dailyStats() : `Du: ${scoreText(mine)}`, { size: 16, color: mine === null ? COLORS.inkMuted : COLORS.ink, font: 'body' });
    if (challenge !== null) line('friend', `Vennen: ${scoreText(challenge.score)}`, { size: 16, color: COLORS.star, font: 'body' });
    const unlockY = placed.get('unlock');
    if (unlocked !== null && unlockY !== undefined) this.buildUnlockBanner(summaryX, unlockY, unlocked, summaryWidth);

    if (this.mode === 'daily') {
      this.buildDailyButtons(buttonsX, buttonsTop, accent, landscape);
      return;
    }
    const nextLevel = this.mode === 'campaign' ? journeyNextLevel(stars, access) : this.outcome.nextLevelId;
    const isFree = this.mode === 'free';
    const canContinue = nextLevel !== null && (isFree || (this.mode === 'campaign' ? s.modes.campaign.isUnlocked(nextLevel) : this.outcome.nextUnlocked));
    const toWorldMap = this.mode === 'campaign' || isFree;
    this.primary = (): void => {
      if (canContinue && nextLevel !== null) this.scene.start(SCENE.board, { mode: this.mode, levelId: nextLevel });
      else this.scene.start(toWorldMap ? SCENE.worldMap : SCENE.menu, toWorldMap ? { world } : undefined);
    };
    makeButton(this, {
      x: buttonsX, y: buttonsTop, width: 268, height: 58,
      label: canContinue ? (this.mode === 'sticky' || this.mode === 'fastlengde' ? 'Neste prøvebrett  →' : 'Neste speil  →') : toWorldMap ? 'Til verdenskartet  →' : 'Til menyen  →', accent,
      onClick: this.primary,
    });
    if (this.mode === 'campaign' && trial !== undefined && trial.id === 'journey-quota-01' && journeyTrialUnlocked('journey-quota-02', s.store.data)) {
      makeButton(this, { x: buttonsX, y: buttonsTop + 126, width: 268, height: 44, label: 'Øv mer: Spar flyttene', labelSize: 14, accent: COLORS.line,
        onClick: () => this.scene.start(SCENE.board, { mode: 'campaign', levelId: 'journey-quota-02' }) });
    }
    if (campaignLevel) {
      if (adaptive !== null) {
        makeButton(this, { x: buttonsX, y: buttonsTop + 126, width: 268, height: 44,
          label: offer !== null ? 'Prøv mestringsprøven' : 'Øv på et kjent speil', labelSize: 14, accent: COLORS.line,
          onClick: () => this.scene.start(SCENE.board, { mode: 'campaign', levelId: adaptive }) });
        if (checkpoint !== null) {
          const opensWorld = world < WORLD_COUNT && !isWorldUnlocked(world + 1, s.store.stars(), campaignProgress(s.store.data).access);
          const reward = opensWorld ? `Åpne verden ${world + 1}` : 'Få mestringsmerket';
          makeLabel(this, buttonsX, buttonsTop + 160, `${reward} · høyst ${checkpoint.target + 1} trekk`,
            { size: 11, color: COLORS.inkMuted, font: 'body' });
        }
      }
      // Fremdriften står på den mørke flaten under knappene, der ingenting i bakgrunnen forstyrrer den.
      const progress: { text: string; color: number }[] = [];
      if (glimtText !== null && glimtBelow) progress.push({ text: glimtText, color: COLORS.star });
      if (adaptive === null && unlocked === null && oneStrongFromOffer(s.store.data, world)) {
        progress.push({ text: 'Ett sterkt forsøk til åpner mestringsprøven', color: COLORS.inkMuted });
        const feedback = this.outcome.firstAttempt;
        if (feedback !== undefined) progress.push({ text: attemptFeedbackText(feedback), color: feedback.strong ? COLORS.success : COLORS.inkMuted });
      }
      progress.forEach(({ text, color }, i) => {
        const y = progressY + i * 20;
        if (hasRoom(y)) this.fit(makeLabel(this, buttonsX, y, text, { size: 12, color, font: 'body' }), 268);
      });
    }
    const secondaryY = buttonsTop + 70;
    if (!isFree) {
      makeButton(this, {
        x: buttonsX - 70, y: secondaryY, width: 132, height: 44, label: 'Spill igjen', labelSize: 13, accent: COLORS.line,
        onClick: () => this.scene.start(SCENE.board, { mode: this.mode, levelId: this.levelId }),
      });
    }
    // Uten et neste brett går hovedknappen alt til kartet; da åpner denne utfordringene i stedet.
    const toChallenges = this.mode === 'campaign' && !canContinue;
    makeButton(this, {
      x: isFree ? buttonsX : buttonsX + 70, y: secondaryY, width: 132, height: 44, label: toChallenges ? 'Utfordringer' : toWorldMap ? 'Verdenskart' : 'Meny',
      labelSize: 13, accent: COLORS.line,
      onClick: () => {
        if (toChallenges) this.scene.start(SCENE.challenges);
        else if (toWorldMap) this.scene.start(SCENE.worldMap, { world });
        else this.scene.start(SCENE.menu);
      },
    });
  }

  private glimtLine(): string {
    const data = services(this).store.data;
    const solved = Object.entries(data.stars).filter(([id, record]) => parseLevelId(id) !== null && record.stars > 0).length;
    return speilglimtResultLine(solved, speilglimtBalance(data), this.outcome.assisted === true, this.outcome.previousStars === 0);
  }

  private finaleSummary(stars: Readonly<Record<string, number>>): string {
    const earned = Object.entries(stars).reduce((sum, [id, n]) => parseLevelId(id) === null ? sum : sum + n, 0);
    return `★ ${earned} av ${WORLD_COUNT * LEVELS_PER_WORLD * 3} stjerner i alle ${WORLD_COUNT} verdener`;
  }

  /** Streaken leses som lagret: modusen har alt oppdatert den for dagens første løsning. */
  private dailyStats(): string {
    const daily = services(this).store.data.daily;
    return `Tid ${mmss(this.timeMs)} · forsøk ${triesUsed(daily.attempts, this.levelId)} · rekke ${daily.streak}`;
  }

  private fit(label: Phaser.GameObjects.Text, width: number): Phaser.GameObjects.Text {
    return label.setScale(Math.min(1, width / label.width));
  }

  private buildDailyButtons(cx: number, top: number, accent: number, landscape: boolean): void {
    const { store, challenge } = services(this);
    const stars = store.stars();
    const access = campaignProgress(store.data).access;
    const retry = (): void => void this.scene.start(SCENE.board, { mode: 'daily' });
    // Med full pott er det ingenting igjen å hente i dag, så hovedveien går til reisen.
    const onward = this.outcome.stars === 3 && !journeyComplete(stars, access);
    const started = Object.values(stars).some((n) => n > 0);
    const toJourney = (): void => void this.scene.start(SCENE.board, { mode: 'campaign', levelId: journeyDestination(stars, access) });
    const score = challengeScore(store.data.daily.attempts, this.levelId);
    const text = score === null ? null : challengeText({ puzzleId: this.levelId, score }, window.location.href, challenge !== null);
    const share = (): void => {
      if (text === null) return;
      void shareText(text).then((result) => {
        if (!this.scene.isActive()) return;
        this.sharing = result;
        this.rebuild();
      });
    };
    const again = { label: 'Nytt forsøk', onClick: retry };
    const journey = { label: started ? 'Fortsett reisen' : 'Start reisen', onClick: toJourney };
    const send = { label: this.sharing === 'copied' ? 'Kopiert' : challenge === null ? 'Utfordre venn' : 'Send svar', onClick: share };
    // En avgjort utfordring venter bare på svaret, så da bytter deling og reise plass.
    const reply = challenge !== null && this.outcome.stars === 3;
    const main = reply ? send : onward ? journey : again;
    const side = !reply ? send : onward ? journey : again;
    this.primary = main.onClick;
    makeButton(this, {
      x: cx, y: top, width: 268, height: 58, label: main === send ? main.label : `${main.label}  →`, accent,
      onClick: main.onClick,
    });
    makeButton(this, {
      x: cx - 70, y: top + 70, width: 132, height: 44, label: side.label, labelSize: 13, accent: COLORS.line,
      enabled: side !== send || text !== null,
      onClick: side.onClick,
    });
    if (this.sharing === 'failed') {
      makeLabel(this, cx, top + (landscape ? 105 : 126), 'Kunne ikke kopiere', { size: 12, color: COLORS.danger, font: 'body' });
    }
    makeButton(this, {
      x: cx + 70, y: top + 70, width: 132, height: 44, label: challenge === null ? 'Daglig' : 'Utfordring', labelSize: 13, accent: COLORS.line,
      onClick: () => this.scene.start(SCENE.daily),
    });
  }

  /** Medaljongene tegnes som grafikk, så belønningen matcher juvelene uten fontavhengige stjernetegn. */
  private buildRatingSeal(cx: number, y: number, accent: number, d: ReturnType<typeof durations>, effects: Effects, animate: boolean): void {
    const seal = this.add.graphics();
    seal.fillStyle(COLORS.shadow, 0.72);
    seal.fillCircle(cx, y + 5, 77);
    seal.fillStyle(COLORS.panel, 0.94);
    seal.fillCircle(cx, y, 74);
    seal.lineStyle(1, accent, 0.22);
    seal.strokeCircle(cx, y, 66);
    seal.lineStyle(2, accent, 0.7);
    seal.strokeCircle(cx, y, 74);
    for (let i = 0; i < 12; i++) {
      // Nederste tikk ville krysset «trekk · mål»-linjen rett under seglet.
      if (i === 3) continue;
      const angle = (i / 12) * Math.PI * 2;
      const inner = 79;
      const outer = i % 3 === 0 ? 88 : 84;
      seal.lineStyle(i % 3 === 0 ? 2 : 1, accent, i % 3 === 0 ? 0.7 : 0.28);
      seal.lineBetween(cx + Math.cos(angle) * inner, y + Math.sin(angle) * inner, cx + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
    }

    for (let i = 0; i < 3; i++) {
      const filled = i < this.outcome.stars;
      const x = cx + (i - 1) * 49;
      const medal = this.add.graphics();
      medal.fillStyle(COLORS.shadow, 0.85);
      medal.fillCircle(0, 3, 22);
      medal.fillStyle(filled ? COLORS.panel : COLORS.background, 1);
      medal.fillCircle(0, 0, 21);
      medal.lineStyle(filled ? 2.5 : 1.5, filled ? COLORS.star : COLORS.locked, filled ? 1 : 0.55);
      medal.strokeCircle(0, 0, 21);
      medal.lineStyle(1, filled ? COLORS.star : COLORS.line, filled ? 0.45 : 0.3);
      medal.strokeCircle(0, 0, 16);
      const glyph = filled ? COLORS.star : COLORS.locked;
      medal.fillStyle(glyph, filled ? 1 : 0.4);
      medal.fillPoints([{ x: 0, y: -11 }, { x: 4, y: -4 }, { x: 11, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 11 }, { x: -4, y: 4 }, { x: -11, y: 0 }, { x: -4, y: -4 }], true);
      const holder = this.add.container(x, y, [medal]);
      if (filled && animate) {
        holder.setScale(0);
        this.tweens.add({ targets: holder, scale: 1, duration: d.normal, ease: EASING.pop, delay: i * d.snap });
      }
    }
    if (animate && this.outcome.stars === 3) {
      effects.confetti(cx, y, 54);
    }
  }

  private resultEyebrow(world: number): string {
    if (this.mode === 'sticky') return `STICKY  ·  PRØVEBRETT ${this.levelId.slice(-2)}/03`;
    if (this.mode === 'fastlengde') return `FAST LENGDE  ·  PRØVEBRETT ${this.levelId.slice(-2)}/${FAST_LENGDE_LEVELS.length}`;
    if (this.mode === 'daily') return services(this).challenge === null ? 'DAGENS SPEIL ER ÅPNET'
      : `UTFORDRING  ·  ${formatDailyDate(parseDailyPuzzleId(this.levelId)?.dateKey ?? '').toUpperCase()}`;
    if (this.mode === 'free') return `FRI SPILLING  ·  VERDEN ${world}`;
    const trial = journeyTrial(this.levelId);
    return trial === undefined ? `VERDEN ${world}  ·  NIVÅ ${parseLevelId(this.levelId)?.n ?? 1}` : `${trial.displayTitle.toUpperCase()}  ·  VERDEN ${world}`;
  }

  private buildUnlockBanner(x: number, y: number, world: number, maxWidth: number): void {
    const w = Math.min(maxWidth, 320);
    const height = 38;
    const g = this.add.graphics();
    g.fillStyle(worldAccent(world), 1);
    g.fillRoundedRect(-w / 2, -height / 2, w, height, RADIUS.panel);
    const label = makeLabel(this, 0, 0, `Verden ${world} låst opp!`, { size: 16, color: COLORS.background, bold: true });
    this.add.container(x, y, [g, label]);
  }
}
