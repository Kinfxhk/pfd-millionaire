import './styles/main.css';
import {
  LADDER,
  type CameraPreset,
  type ChineseScript,
  type ChoiceKey,
  type LangCode,
  type LifelineId,
  type QuestionItem,
  type RiskMode,
} from './types';
import { UI_STRINGS } from './i18n/uiStrings';
import { formatChinese } from './i18n/chineseScript';
import { StudioScene } from './scene/StudioScene';
import { AudioBroadcast } from './engine/AudioBroadcast';
import { QuestionDeck } from './engine/QuestionDeck';
import { downloadResultCardPNG } from './ui/BreachCardCanvas';

const DISPLAY_LABELS: ChoiceKey[] = ['A', 'B', 'C', 'D'];
const CONFIRM_SECONDS = 5;
const ALL_LIFELINES: LifelineId[] = [
  'fifty_fifty',
  'freeze_time',
  'retail_poll',
  'double_dip',
  'switch_q',
  'risk_manager',
  'xray_clause',
];

const CAM_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'CRANE_ORBIT', label: 'ORBIT' },
  { id: 'TWO_SHOT', label: '2-SHOT' },
  { id: 'HOST_CU', label: 'HOST' },
  { id: 'CONTESTANT_CU', label: 'PLAYER' },
  { id: 'OTS_DESK', label: 'OTS' },
  { id: 'FINAL_DOLLY', label: 'DOLLY' },
  { id: 'CROWD_SWEEP', label: 'CROWD' },
];

type ScreenPhase = 'title' | 'intro' | 'playing' | 'confirm_window' | 'resolving' | 'explained' | 'risk_choice' | 'gameover';

class MillionaireApp {
  private hudRoot = document.getElementById('hud-root')!;
  private studio: StudioScene;
  private audio = new AudioBroadcast();
  private deck = new QuestionDeck();

  private lang: LangCode = 'zh-HK';
  private script: ChineseScript = 'hant';
  private phase: ScreenPhase = 'title';
  private selectedLoadout = new Set<LifelineId>(['fifty_fifty', 'freeze_time', 'retail_poll', 'risk_manager']);
  private activeLifelines = new Map<LifelineId, boolean>(); // true = available

  private currentTier = 1; // 1..15
  private currentQ: QuestionItem | null = null;
  private displayOrder = [...DISPLAY_LABELS]; // supports Red-Folder News slippage shuffle!
  private riskMode: RiskMode = 'eod_safe';

  private timeLimit = 30;
  private timeLeft = 30;
  private questionStartTs = 0;
  private questionDeadline = 0;
  private countdownTimer: number | null = null;
  private heckleFlags = { early: false, mid: false, urgent: false };

  private eliminated = new Set<ChoiceKey>();
  private pollVisible = false;
  private riskHintVisible = false;
  private xrayVisible = false;
  private keywordHighlight = false;
  private doubleDipActive = false;
  private doubleDipAttemptsLeft = 0;
  private skippedQuestion: { question: QuestionItem; label: ChoiceKey } | null = null;

  private newsEventActive = false;
  private newsBlurActive = false;
  private newsUsedThisRun = false;

  private pendingChoice: ChoiceKey | null = null;
  private firstPickedChoice: ChoiceKey | null = null;
  private confirmCountdown = CONFIRM_SECONDS;
  private confirmStartedAt = 0;
  private shakenOutCount = 0;

  private badges = new Set<string>();
  private complianceFlags: { text: string; tone: 'warn' | 'red' | 'green' }[] = [];
  private hostBanner: {
    lineId: string;
    speakerType: 'host' | 'risk';
    customText?: string;
    alert?: boolean;
    visible: boolean;
  } = {
    lineId: '',
    speakerType: 'host',
    visible: false,
  };
  private bannerTimer: number | null = null;

  private lastOutcome: 'legend' | 'walkaway' | 'breach' = 'breach';
  private lastCorrect = false;
  private lastPickedForDisplay: ChoiceKey | null = null;
  private finalPrizeUsd = 0;
  private tiersCleared = 0;
  private missedIsTimeout = false;
  private missedId = '';
  private mobileLadderOpen = false;

  constructor() {
    // URL query ?lang=en / zh-CN / zh-HK & ?script=hant / hans support for propfirmsdrama.com deep links!
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang === 'en' || qLang === 'zh-CN' || qLang === 'zh-HK') {
      this.lang = qLang;
    }
    const qScript = params.get('script');
    if (qScript === 'hant' || qScript === 'hans') {
      this.script = qScript;
    } else {
      try {
        const saved = window.localStorage.getItem('pfd_millionaire_script');
        if (saved === 'hant' || saved === 'hans') this.script = saved;
      } catch {
        // ignore storage restrictions
      }
    }
    this.syncHtmlLang();

    const canvasRoot = document.getElementById('canvas-root')!;
    this.studio = new StudioScene(canvasRoot);
    this.studio.bindAudioState(
      () => this.audio.getVoiceAmplitude(),
      () => (this.phase === 'playing' && this.timeLeft <= 10 ? 1 - this.timeLeft / 10 : 0)
    );
    this.studio.setMood('idle');
    this.studio.setCamera('CRANE_ORBIT', true);

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    this.render();
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.phase === 'playing' && !this.newsBlurActive) {
      const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      const idx = map[e.key.toLowerCase()];
      if (idx !== undefined) {
        const origKey = this.displayOrder[idx];
        if (!this.eliminated.has(origKey)) this.onPickOption(origKey);
      }
    } else if (this.phase === 'confirm_window' && e.code === 'Space') {
      e.preventDefault();
      this.lockFinalAnswer();
    } else if (this.phase === 'explained' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      this.advanceAfterExplanation();
    }
  }

  private tc(text: string): string {
    return formatChinese(text, this.lang, this.script);
  }

  private syncHtmlLang(): void {
    if (this.lang === 'en') {
      document.documentElement.lang = 'en';
    } else if (this.script === 'hans') {
      document.documentElement.lang = 'zh-Hans';
    } else {
      document.documentElement.lang = this.lang === 'zh-HK' ? 'zh-Hant-HK' : 'zh-Hant';
    }
  }

  private getBannerDisplay(): { speaker: string; text: string } {
    const ui = UI_STRINGS[this.lang];
    const speaker = this.tc(this.hostBanner.speakerType === 'host' ? ui.hostSpeaker : ui.riskSpeaker);
    const rawText =
      this.hostBanner.customText ||
      (this.hostBanner.lineId ? this.audio.getLineText(this.hostBanner.lineId, this.lang) : '');
    return { speaker, text: this.tc(rawText) };
  }

  private getMissedReasonText(): string {
    if (this.lastOutcome !== 'breach') return '';
    if (this.missedIsTimeout) {
      if (this.lang === 'en') return 'Failed to execute before clock expiry — Auto Margin Call Liquidation.';
      if (this.lang === 'zh-CN') return this.tc('超时未下单，触发系统自动 Margin Call 强制平仓。');
      return this.tc('逾時未落單，觸發系統自動 Margin Call 強制平倉。');
    }
    return this.tc(this.currentQ?.i18n[this.lang].breachReason || '');
  }

  private patchHostBanner(): void {
    const el = this.hudRoot.querySelector<HTMLElement>('.host-banner');
    if (!el) return;
    el.classList.toggle('visible', this.hostBanner.visible);
    el.classList.toggle('alert', Boolean(this.hostBanner.alert));
    const { speaker, text } = this.getBannerDisplay();
    const k = el.querySelector<HTMLElement>('.host-banner-kicker');
    const t = el.querySelector<HTMLElement>('.host-banner-text');
    if (k) k.textContent = speaker;
    if (t) t.textContent = text;
  }

  private patchTimerPill(): void {
    const pill = this.hudRoot.querySelector<HTMLElement>('.timer-pill');
    if (!pill) return;
    pill.textContent = `⏱ ${String(this.timeLeft).padStart(2, '0')}s`;
    pill.classList.toggle('danger', this.timeLeft <= 6);
    pill.classList.toggle('warn', this.timeLeft > 6 && this.timeLeft <= 12);
  }

  private patchConfirmCountdown(): void {
    const el = this.hudRoot.querySelector<HTMLElement>('[data-confirm-clock]');
    if (!el) return;
    el.textContent =
      this.lang === 'en'
        ? `🔒 Auto-locking in ${this.confirmCountdown}s...`
        : this.tc(
            this.lang === 'zh-CN'
              ? `🔒 ${this.confirmCountdown} 秒后自动锁单成交...`
              : `🔒 ${this.confirmCountdown} 秒後自動鎖單成交...`
          );
  }

  private showBanner(lineId: string, speakerType: 'host' | 'risk' = 'host', alert = false, customText?: string): void {
    if (!customText) {
      this.audio.playVoiceLine(lineId, this.lang);
    }
    this.hostBanner = {
      lineId,
      speakerType,
      customText,
      alert,
      visible: true,
    };
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.hostBanner.visible = false;
      this.patchHostBanner();
    }, 6200);
    if (this.hudRoot.querySelector('.host-banner')) {
      this.patchHostBanner();
    } else {
      this.render();
    }
  }

  private pushFlag(text: string, tone: 'warn' | 'red' | 'green'): void {
    const flag = { text, tone };
    this.complianceFlags.unshift(flag);
    this.complianceFlags = this.complianceFlags.slice(0, 3);
    this.render();
    window.setTimeout(() => {
      const index = this.complianceFlags.indexOf(flag);
      if (index === -1) return;
      this.complianceFlags.splice(index, 1);
      this.render();
    }, 6500);
  }

  private startGame(): void {
    this.audio.unlock();
    this.deck.startNewRun();
    this.currentTier = 1;
    this.tiersCleared = 0;
    this.finalPrizeUsd = 0;
    this.shakenOutCount = 0;
    this.riskMode = 'eod_safe';
    this.newsUsedThisRun = false;
    this.badges.clear();
    this.complianceFlags = [];

    this.activeLifelines.clear();
    for (const id of this.selectedLoadout) {
      this.activeLifelines.set(id, true);
    }

    this.phase = 'intro';
    this.audio.playSfx('crowd_cheer_big', 0.72);
    this.studio.actCrowd('StandCheerSit');
    this.studio.actHost('TalkPassionately');
    this.studio.setCamera('CRANE_ORBIT');
    this.render();
    this.showBanner('intro_welcome', 'host');

    window.setTimeout(() => {
      if (this.phase !== 'intro') return;
      this.studio.actCrowd('ChairSitIdle');
      this.loadTier(1);
    }, 1800);
  }

  private loadTier(tier: number, skipped?: QuestionItem): void {
    this.clearTimers();
    this.skippedQuestion = skipped
      ? { question: skipped, label: DISPLAY_LABELS[this.displayOrder.indexOf(skipped.correct)] }
      : null;
    this.currentTier = tier;
    this.currentQ = this.deck.drawForTier(tier);
    this.displayOrder = [...DISPLAY_LABELS];
    this.eliminated.clear();
    this.pollVisible = false;
    this.riskHintVisible = false;
    this.xrayVisible = false;
    this.keywordHighlight = false;
    this.doubleDipActive = false;
    this.doubleDipAttemptsLeft = 0;
    this.pendingChoice = null;
    this.firstPickedChoice = null;
    this.lastPickedForDisplay = null;
    this.heckleFlags = { early: false, mid: false, urgent: false };

    const step = LADDER[tier - 1];
    this.timeLimit = step.timeLimitSec;
    this.timeLeft = step.timeLimitSec;
    this.questionStartTs = performance.now();
    this.questionDeadline = this.questionStartTs + this.timeLimit * 1000;
    this.phase = 'playing';

    // Adaptive studio mood + music bed
    if (tier <= 5) {
      this.studio.setMood('phase1');
      this.audio.setMusic('bed_phase1');
    } else if (tier <= 10) {
      this.studio.setMood('phase2');
      this.audio.setMusic('bed_phase2');
    } else {
      this.studio.setMood('phase3');
      this.audio.setMusic('bed_phase3');
    }

    // Broadcast Camera choreography: Host reads question -> shifts to Two-Shot -> OTS
    this.studio.setCamera('HOST_CU');
    this.studio.actHost('TalkPassionately');
    this.studio.actContestant('ChairSitIdle');

    const question = this.currentQ;
    window.setTimeout(() => {
      if (this.phase === 'playing' && this.currentQ === question) {
        this.studio.setCamera('TWO_SHOT');
        this.studio.actHost('ChairSitIdle');
      }
    }, 2400);

    // Random Red-Folder High-Impact News Blackout Event (once per run between Q6-Q13)!
    this.newsEventActive = false;
    this.newsBlurActive = false;
    if (!skipped && !this.newsUsedThisRun && tier >= 6 && tier <= 13 && (tier === 7 || Math.random() < 0.35)) {
      this.triggerRedFolderNews();
    } else {
      if (skipped) this.showBanner('life_switch', 'host');
      const qTxt = this.currentQ.i18n[this.lang].question;
      this.audio.speakQuestion(qTxt, this.lang, this.currentQ.i18n['zh-CN'].question);
    }

    this.startQuestionTimer();
    this.render();
  }

  private triggerRedFolderNews(): void {
    this.newsUsedThisRun = true;
    this.newsEventActive = true;
    this.newsBlurActive = true;
    this.studio.setMood('news_alert');
    this.studio.director.triggerShake(0.14);
    this.audio.playSfx('red_news_alarm', 0.8);
    this.showBanner('news_alert', 'host', true);
    this.pushFlag(UI_STRINGS[this.lang].newsAlertTitle, 'red');

    // After 1.8s spread-widening blur, slippage shuffles visual slot positions!
    window.setTimeout(() => {
      if (this.phase !== 'playing') return;
      const arr = [...DISPLAY_LABELS];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      this.displayOrder = arr;
      this.newsBlurActive = false;
      this.studio.setMood(this.currentTier <= 10 ? 'phase2' : 'phase3');
      if (this.currentQ) this.audio.speakQuestion(this.currentQ.i18n[this.lang].question, this.lang, this.currentQ.i18n['zh-CN'].question);
      this.render();
    }, 1800);
  }

  // Recompute from the deadline when a background tab or a busy frame delays a tick.
  private startCountdown(deadline: () => number, onTick: (seconds: number) => void): void {
    this.clearTimers();
    const tick = () => {
      const remaining = Math.max(0, deadline() - performance.now());
      const seconds = Math.ceil(remaining / 1000);
      if (seconds > 0) {
        const nextTick = remaining - (seconds - 1) * 1000;
        this.countdownTimer = window.setTimeout(tick, Math.ceil(nextTick));
      }
      onTick(seconds);
    };
    tick();
  }

  private startQuestionTimer(): void {
    this.startCountdown(() => this.questionDeadline, (seconds) => {
      if (this.phase !== 'playing' || this.timeLeft === seconds) return;
      this.timeLeft = seconds;
      const ratio = this.timeLeft / this.timeLimit;

      // Millisecond-synced countdown ticks & Lub-Dub heartbeat
      this.audio.playCountdownTick(this.timeLeft);

      // Dynamic Idle Host Heckling & Camera Cuts!
      if (!this.heckleFlags.early && ratio <= 0.65 && this.timeLeft > 12) {
        this.heckleFlags.early = true;
        this.studio.setCamera('HOST_CU');
        this.studio.actHost('TalkHandsOpen');
        this.studio.actContestant('ConfusedScratch');
        const pick = ['heckle_early_1', 'heckle_early_2', 'heckle_early_3'][Math.floor(Math.random() * 3)];
        this.showBanner(pick, 'host');
      } else if (!this.heckleFlags.mid && ratio <= 0.35 && this.timeLeft > 6) {
        this.heckleFlags.mid = true;
        this.studio.setCamera('CONTESTANT_CU');
        this.studio.actContestant('ConfusedScratch');
        this.studio.actHost('TalkHandsOpen');
        const pick = ['heckle_mid_1', 'heckle_mid_2', 'heckle_mid_3'][Math.floor(Math.random() * 3)];
        this.showBanner(pick, 'host');
      } else if (!this.heckleFlags.urgent && this.timeLeft === 6) {
        this.heckleFlags.urgent = true;
        this.studio.setCamera('FINAL_DOLLY');
        const pick = ['heckle_urgent_1', 'heckle_urgent_2'][Math.floor(Math.random() * 2)];
        this.showBanner(pick, 'host', true);
      }

      if (this.timeLeft <= 0) {
        this.handleTimeoutBreach();
      } else {
        this.patchTimerPill();
      }
    });
  }

  private clearTimers(): void {
    if (this.countdownTimer !== null) {
      window.clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private canPlay(): boolean {
    if (this.phase !== 'playing') return false;
    // An input event can run before an overdue timer callback.
    this.timeLeft = Math.max(0, Math.ceil((this.questionDeadline - performance.now()) / 1000));
    if (this.timeLeft > 0) return true;
    this.handleTimeoutBreach();
    return false;
  }

  private onPickOption(choice: ChoiceKey): void {
    if (!this.canPlay() || !this.currentQ || this.newsBlurActive || this.eliminated.has(choice)) return;

    // If Double Dip is active, resolve immediately without the 5s regret window!
    if (this.doubleDipActive) {
      this.pendingChoice = choice;
      this.lockFinalAnswer();
      return;
    }

    // Track initial pick to detect if host gaslighting shakes the player off a correct answer!
    if (!this.firstPickedChoice) {
      this.firstPickedChoice = choice;
    }

    this.pendingChoice = choice;
    this.phase = 'confirm_window';
    this.confirmCountdown = CONFIRM_SECONDS;
    this.confirmStartedAt = performance.now();

    this.audio.playSfx('final_lock', 0.72);
    this.studio.setMood('final_lock');
    this.studio.setCamera('FINAL_DOLLY');
    this.studio.actHost('TalkHandsOpen');

    // Host Gaslighting — triggers REGARDLESS of whether the player picked right or wrong!
    const gPick = ['gaslight_1', 'gaslight_2', 'gaslight_3', 'gaslight_4'][Math.floor(Math.random() * 4)];
    this.showBanner(gPick, 'host');

    this.startCountdown(() => this.confirmStartedAt + CONFIRM_SECONDS * 1000, (seconds) => {
      if (this.confirmCountdown === seconds) return;
      this.confirmCountdown = seconds;
      this.audio.playCountdownTick(this.confirmCountdown);
      if (this.confirmCountdown <= 0) {
        this.lockFinalAnswer();
      } else {
        this.patchConfirmCountdown();
      }
    });

    this.render();
  }

  private cancelConfirmWindow(): void {
    if (this.phase !== 'confirm_window') return;
    const pausedMs = performance.now() - this.confirmStartedAt;
    if (pausedMs >= CONFIRM_SECONDS * 1000) return this.lockFinalAnswer();
    this.questionDeadline += pausedMs;
    this.pendingChoice = null;
    this.phase = 'playing';
    this.studio.setMood(this.currentTier <= 5 ? 'phase1' : this.currentTier <= 10 ? 'phase2' : 'phase3');
    this.studio.setCamera('OTS_DESK');
    this.startQuestionTimer();
    this.render();
  }

  private lockFinalAnswer(): void {
    if (!this.currentQ || !this.pendingChoice) return;
    this.clearTimers();
    const chosen = this.pendingChoice;
    this.lastPickedForDisplay = chosen;
    const elapsedSec = (performance.now() - this.questionStartTs) / 1000;
    const isCorrect = chosen === this.currentQ.correct;

    // Handle Double Dip miss #1
    if (!isCorrect && this.doubleDipActive && this.doubleDipAttemptsLeft > 1) {
      this.doubleDipAttemptsLeft = 1;
      this.eliminated.add(chosen);
      this.pendingChoice = null;
      this.phase = 'playing';
      this.audio.playSfx('crowd_gasp_boo', 0.55);
      this.studio.director.triggerShake(0.14);
      this.studio.setCamera('CONTESTANT_CU');
      this.showBanner('life_double_miss1', 'host', true);
      this.startQuestionTimer();
      this.render();
      return;
    }

    // Only a final miss counts, even if Double Dip allowed a retry.
    if (!isCorrect && this.firstPickedChoice === this.currentQ.correct) {
      this.shakenOutCount++;
    }

    this.phase = 'resolving';
    this.audio.playSfx('final_lock', 0.85);
    this.studio.setCamera('FINAL_DOLLY');
    this.render();

    // Dramatic 1.25s studio suspense beat before revealing!
    window.setTimeout(() => {
      if (!this.currentQ) return;
      this.lastCorrect = isCorrect;

      if (isCorrect) {
        this.tiersCleared = this.currentTier;
        const step = LADDER[this.currentTier - 1];
        this.finalPrizeUsd = step.prizeUsd;
        this.studio.setMood('correct');

        // Easter egg checks!
        if (elapsedSec < 1.5) {
          this.badges.add('⚡ HFT Latency Arb Flag');
          this.pushFlag('COMPLIANCE FLAG: <1.5s Sub-Second Fill (Suspected HFT)', 'warn');
          this.showBanner('hft_flag', 'risk');
        }
        if (this.timeLeft <= 2) {
          this.badges.add('🎯 Zero-Tick Last-Second Fill');
          this.pushFlag('ZERO-TICK FILL · Last-Second Execution!', 'green');
        }
        if (this.pollVisible && this.currentQ.retailPoll[chosen] <= 22) {
          this.badges.add('🦈 Inverse Retail Contrarian');
        }

        if (this.currentTier === 15) {
          this.audio.setMusic(null);
          this.audio.playSfx('crowd_cheer_big', 0.9);
          this.studio.setCamera('CRANE_ORBIT');
          this.studio.actContestant('VictoryCheer');
          this.studio.actHost('SittingClap');
          this.studio.actCrowd('StandCheerSit');
          this.showBanner('correct_million', 'host');
          this.lastOutcome = 'legend';
          if (this.riskMode === 'intraday_gambler') this.badges.add('🔥 NO-SAFETY GAMBLER LEGEND');
          this.phase = 'gameover';
        } else if (step.milestone === 'SAFE_1' || (step.milestone === 'SAFE_2' && this.riskMode === 'eod_safe')) {
          this.audio.playSfx('crowd_cheer_big', 0.85);
          this.studio.setCamera('CROWD_SWEEP');
          this.studio.actContestant('SitCheer');
          this.studio.actHost('SittingClap');
          this.studio.actCrowd('StandCheerSit');
          this.showBanner('correct_milestone', 'host');
          this.phase = 'explained';
        } else {
          this.audio.playSfx('crowd_applause', 0.78);
          this.studio.setCamera('TWO_SHOT');
          this.studio.actContestant('SitCheer');
          this.studio.actHost('SittingClap');
          this.studio.actCrowd('SittingClap');
          const cLine = ['correct_1', 'correct_2', 'correct_3'][Math.floor(Math.random() * 3)];
          if (elapsedSec >= 1.5) this.showBanner(cLine, 'host');
          this.phase = 'explained';
        }
      } else {
        this.triggerBreach(false);
      }
      this.render();
    }, 1250);
  }

  private handleTimeoutBreach(): void {
    this.clearTimers();
    this.lastCorrect = false;
    this.triggerBreach(true);
    this.render();
  }

  private triggerBreach(isTimeout: boolean): void {
    this.audio.setMusic(null);
    this.audio.playSfx('breach_slam', 0.9);
    window.setTimeout(() => {
      if (this.phase === 'gameover') this.audio.playSfx('crowd_gasp_boo', 0.8);
    }, 260);
    this.studio.setMood('breach');
    this.studio.director.triggerShake(0.32);
    this.studio.setCamera('CROWD_SWEEP');
    this.studio.actHost('StandAngry');
    this.studio.actContestant('TantrumSit');
    this.studio.actCrowd('ChairSitIdle');

    // Compute guaranteed safety floor
    if (this.tiersCleared >= 10 && this.riskMode === 'eod_safe') {
      this.finalPrizeUsd = 300000;
    } else if (this.tiersCleared >= 5) {
      this.finalPrizeUsd = 50000;
    } else {
      this.finalPrizeUsd = 0;
    }

    this.missedId = this.currentQ?.id || 'RISK';
    this.missedIsTimeout = isTimeout;

    this.showBanner(isTimeout ? 'wrong_timeout' : Math.random() < 0.5 ? 'wrong_1' : 'wrong_2', 'host', true);
    this.lastOutcome = 'breach';
    this.phase = 'gameover';
  }

  private walkAway(): void {
    if (!this.canPlay() || this.doubleDipActive || this.tiersCleared === 0) return;
    this.clearTimers();
    this.audio.setMusic(null);
    this.audio.playSfx('crowd_walkaway', 0.8);
    this.studio.setMood('correct');
    this.studio.setCamera('TWO_SHOT');
    this.studio.actHost('SittingClap');
    this.studio.actCrowd('SittingClap');
    this.showBanner('walkaway_confirm', 'host');
    this.finalPrizeUsd = LADDER[this.tiersCleared - 1].prizeUsd;
    this.lastOutcome = 'walkaway';
    this.phase = 'gameover';
    this.render();
  }

  private advanceAfterExplanation(): void {
    if (this.phase !== 'explained') return;
    // After clearing Q5 ($50K), present the EOD Conservative vs Intraday Gambler Risk Mode decision!
    if (this.currentTier === 5) {
      this.phase = 'risk_choice';
      this.studio.setCamera('CRANE_ORBIT');
      this.showBanner('phase2_enter', 'host');
      this.render();
      return;
    }
    if (this.currentTier === 10 && this.riskMode === 'eod_safe') {
      this.showBanner('phase3_enter', 'host');
    }
    this.loadTier(this.currentTier + 1);
  }

  private pickRiskMode(mode: RiskMode): void {
    this.riskMode = mode;
    if (mode === 'intraday_gambler') {
      // Grant 2 extra lifelines that weren't in the player's initial loadout!
      const missing = ALL_LIFELINES.filter((id) => !this.activeLifelines.has(id));
      let added = 0;
      for (const id of missing) {
        if (added >= 2) break;
        this.activeLifelines.set(id, true);
        added++;
      }
      this.audio.playSfx('lifeline_chime', 0.85);
      this.showBanner('risk_mode_gambler', 'host');
      this.pushFlag('INTRADAY GAMBLER MODE: Q10 Floor Removed (+2 Lifelines!)', 'warn');
    }
    this.loadTier(6);
  }

  private useLifeline(id: LifelineId): void {
    if (!this.canPlay() || !this.currentQ || this.newsBlurActive || !this.activeLifelines.get(id)) return;
    if (this.doubleDipActive) return; // Double Dip locks all other lifelines!

    this.activeLifelines.set(id, false);
    const q = this.currentQ;

    switch (id) {
      case 'fifty_fifty': {
        this.audio.playSfx('fifty_fifty', 0.8);
        const keep = new Set<ChoiceKey>(q.fiftyFiftyKeep);
        for (const k of DISPLAY_LABELS) {
          if (!keep.has(k)) this.eliminated.add(k);
        }
        this.showBanner('life_5050', 'host');
        break;
      }
      case 'freeze_time': {
        this.audio.playSfx('lifeline_chime', 0.78);
        this.timeLeft += 45;
        this.timeLimit += 45;
        this.questionDeadline += 45000;
        this.keywordHighlight = true;
        this.studio.setCamera('TWO_SHOT');
        this.showBanner('life_freeze', 'host');
        break;
      }
      case 'retail_poll': {
        this.audio.playSfx('crowd_murmur', 0.75);
        this.pollVisible = true;
        this.studio.setCamera('CROWD_SWEEP');
        this.showBanner('life_poll', 'host');
        break;
      }
      case 'double_dip': {
        this.audio.playSfx('lifeline_chime', 0.82);
        this.doubleDipActive = true;
        this.doubleDipAttemptsLeft = 2;
        this.showBanner('life_double', 'host');
        break;
      }
      case 'switch_q': {
        this.audio.playSfx('fifty_fifty', 0.75);
        this.loadTier(this.currentTier, q);
        return;
      }
      case 'risk_manager': {
        this.audio.playSfx('lifeline_chime', 0.78);
        this.riskHintVisible = true;
        this.studio.setCamera('HOST_CU');
        this.studio.actHost('TalkHandsOpen');
        this.showBanner('life_risk', 'risk');
        break;
      }
      case 'xray_clause': {
        this.audio.playSfx('lifeline_chime', 0.78);
        this.xrayVisible = true;
        this.keywordHighlight = true;
        this.showBanner('life_xray', 'risk');
        break;
      }
    }
    this.render();
  }

  private escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private highlightKeywords(text: string, keywords?: string[]): string {
    const converted = this.tc(text);
    if (!this.keywordHighlight || !keywords?.length) return this.escapeHtml(converted);

    // Match once on plain text so later keywords (e.g. CL) cannot alter the span markup.
    const pattern = keywords
      .filter((kw) => kw && kw.length >= 2)
      .flatMap((kw) => [this.tc(kw), kw])
      .sort((a, b) => b.length - a.length)
      .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    if (!pattern) return this.escapeHtml(converted);
    return converted
      .split(new RegExp('(' + pattern + ')', 'gi'))
      .map((part, i) => i % 2 ? `<span class="kw-hl">${this.escapeHtml(part)}</span>` : this.escapeHtml(part))
      .join('');
  }

  private render(): void {
    const ui = UI_STRINGS[this.lang];
    const tc = (s: string) => this.tc(s);
    const currentStep = LADDER[this.currentTier - 1];
    const qLoc = this.currentQ ? this.currentQ.i18n[this.lang] : null;
    const cantoneseLabel = this.script === 'hans' ? '广东话' : '廣東話';
    const mandarinLabel = this.script === 'hans' ? '普通话' : '普通話';

    const topBar = `
      <header class="top-bar">
        <div class="brand-cluster">
          <a class="brand-pill" href="https://propfirmsdrama.com/?utm_source=millionaire3d&utm_medium=header" target="_blank" rel="noopener">
            <span class="live-dot"></span>
            <span class="brand-title brand-title-full">PROPFIRMS <span>DRAMA</span> · MILLIONAIRE 3D</span>
            <span class="brand-title brand-title-short">PFD <span>$1M</span> 3D</span>
          </a>
          <span class="bank-badge">${tc(ui.bankCounter(this.deck.getTotalCount(), this.deck.getUnseenCount()))}</span>
          ${
            this.phase !== 'title'
              ? `<button class="icon-btn mobile-only-btn ${this.mobileLadderOpen ? 'active' : ''}" data-action="toggle-ladder">🪜 Q${this.currentTier} · $${(currentStep.prizeUsd / 1000).toFixed(0)}K</button>`
              : ''
          }
          <button class="icon-btn mobile-only-btn" data-action="cycle-cam">🎥 ${this.studio.director.autoMode ? 'AUTO' : this.studio.director.currentPreset.replace('_', ' ').slice(0, 6)}</button>
        </div>

        <div class="cam-bar">
          <button class="cam-btn ${this.studio.director.autoMode ? 'active' : ''}" data-action="cam-auto">${tc(ui.autoCam)}</button>
          ${CAM_BUTTONS.map(
            (c) => `<button class="cam-btn ${!this.studio.director.autoMode && this.studio.director.currentPreset === c.id ? 'active' : ''}" data-cam="${c.id}">${c.label}</button>`
          ).join('')}
        </div>

        <div class="top-controls">
          <div class="seg-group">
            <button class="seg-btn ${this.lang === 'zh-HK' ? 'active' : ''}" data-lang="zh-HK">${cantoneseLabel}</button>
            <button class="seg-btn ${this.lang === 'zh-CN' ? 'active' : ''}" data-lang="zh-CN">${mandarinLabel}</button>
            <button class="seg-btn ${this.lang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
          </div>
          ${
            this.lang !== 'en'
              ? `<div class="seg-group script-group" title="繁體中文 / 简体中文">
                  <button class="seg-btn ${this.script === 'hant' ? 'active' : ''}" data-script="hant">繁</button>
                  <button class="seg-btn ${this.script === 'hans' ? 'active' : ''}" data-script="hans">简</button>
                </div>`
              : ''
          }
          <div style="display:flex;gap:4px">
            <button class="icon-btn ${this.audio.readQuestionAloud ? 'active' : ''}" data-action="toggle-tts">
              ${tc(this.audio.readQuestionAloud ? ui.readQOn : ui.readQOff)}
            </button>
            <button class="icon-btn ${!this.audio.muted ? 'active' : ''}" data-action="toggle-mute">
              ${tc(this.audio.muted ? ui.soundOff : ui.soundOn)}
            </button>
          </div>
        </div>
      </header>
    `;

    const ladderHtml =
      this.phase !== 'title'
        ? `
      <aside class="ladder-panel ${this.mobileLadderOpen ? 'mobile-open' : ''}">
        <div class="ladder-head">
          <span>${tc(ui.ladderTitle)}</span>
          <span>${this.riskMode === 'intraday_gambler' ? 'GAMBLER' : 'EOD'}</span>
        </div>
        <div class="ladder-list">
          ${LADDER.map((st) => {
            const isSafe = st.milestone === 'SAFE_1' || st.milestone === 'SAFE_2';
            const disabledSafe = st.milestone === 'SAFE_2' && this.riskMode === 'intraday_gambler';
            const cls = [
              'ladder-row',
              isSafe ? 'safe' : '',
              disabledSafe ? 'disabled-safe' : '',
              st.tier <= this.tiersCleared ? 'passed' : '',
              st.tier === this.currentTier && this.phase !== 'gameover' ? 'current' : '',
            ].join(' ');
            return `<div class="${cls}"><span>Q${st.tier}</span><span>$${st.prizeUsd.toLocaleString('en-US')}</span></div>`;
          }).join('')}
        </div>
      </aside>
    `
        : '';

    const bannerDisp = this.getBannerDisplay();
    const bannerHtml = `
      <div class="host-banner ${this.hostBanner.visible ? 'visible' : ''} ${this.hostBanner.alert ? 'alert' : ''}">
        <div class="host-banner-kicker">${this.escapeHtml(bannerDisp.speaker)}</div>
        <div class="host-banner-text">${this.escapeHtml(bannerDisp.text)}</div>
      </div>
    `;

    const flagsHtml = `
      <div class="flag-stack">
        ${this.complianceFlags.map((f) => `<div class="flag-chip ${f.tone}">${this.escapeHtml(tc(f.text))}</div>`).join('')}
      </div>
    `;

    let bottomDeck = '';
    if (this.currentQ && qLoc && (this.phase === 'playing' || this.phase === 'confirm_window' || this.phase === 'resolving' || this.phase === 'explained')) {
      const timerClass = this.timeLeft <= 6 ? 'danger' : this.timeLeft <= 12 ? 'warn' : '';
      const catLabel = tc(ui.categories[this.currentQ.category] || this.currentQ.category);
      const lockedPrize = this.tiersCleared > 0 ? '$' + LADDER[this.tiersCleared - 1].prizeUsd.toLocaleString('en-US') : '$0';

      const drawers: string[] = [];
      if (this.doubleDipActive) {
        drawers.push(`<div><strong>${tc(ui.doubleDipActive)}</strong></div>`);
      }
      if (this.skippedQuestion) {
        const { question: sq, label } = this.skippedQuestion;
        const skippedAns = `${label}: ${sq.i18n[this.lang].options[sq.correct]}`;
        drawers.push(`<div style="color:var(--warn)">${this.escapeHtml(tc(ui.switchedReveal(skippedAns)))}</div>`);
      }
      if (this.riskHintVisible) {
        drawers.push(`<div><strong>${tc(ui.riskSpeaker)}:</strong> ${this.escapeHtml(tc(qLoc.riskManagerHint))}</div>`);
      }
      if (this.xrayVisible) {
        drawers.push(`<div><strong>🔬 X-Ray:</strong> ${this.escapeHtml(tc(qLoc.xrayTip))}</div>`);
      }
      if (this.pollVisible) {
        drawers.push(`
          <div>
            <div style="font-size:11.5px;color:var(--warn);margin-bottom:4px">${tc(ui.pollDisclaimer)}</div>
            <div class="poll-grid">
              ${this.displayOrder
                .map((origKey, idx) => {
                  const pct = this.currentQ!.retailPoll[origKey];
                  const visLabel = DISPLAY_LABELS[idx];
                  return `
                    <div class="poll-bar-wrap">
                      <div style="display:flex;justify-content:space-between"><span>${visLabel}</span><span>${pct}%</span></div>
                      <div class="poll-track"><div class="poll-fill" style="width:${pct}%"></div></div>
                    </div>`;
                })
                .join('')}
            </div>
          </div>
        `);
      }

      const confirmBar =
        this.phase === 'confirm_window'
          ? `
        <div class="confirm-bar">
          <div style="font-size:13px;font-weight:700" data-confirm-clock>
            ${
              this.lang === 'en'
                ? `🔒 Auto-locking in ${this.confirmCountdown}s...`
                : tc(
                    this.lang === 'zh-CN'
                      ? `🔒 ${this.confirmCountdown} 秒后自动锁单成交...`
                      : `🔒 ${this.confirmCountdown} 秒後自動鎖單成交...`
                  )
            }
          </div>
          <div style="display:flex;gap:8px">
            <button class="ghost-btn" data-action="cancel-confirm">${tc(ui.changeOrder)}</button>
            <button class="primary-btn" data-action="lock-now">${tc(ui.lockOrder)}</button>
          </div>
        </div>
      `
          : '';

      const explainBar =
        this.phase === 'explained'
          ? `
        <div class="q-card" style="border-color:var(--ok)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="stamp-badge pass" style="margin:0">${tc(ui.correctStamp)}</span>
            <button class="primary-btn" data-action="next-tier">${tc(ui.nextQuestion)}</button>
          </div>
          <div class="expl-box" style="margin-bottom:0">${this.escapeHtml(tc(qLoc.explanation))}</div>
        </div>
      `
          : '';

      bottomDeck = `
        <div class="bottom-scrim">
        <section class="bottom-deck">
          <div class="meta-strip">
            <div class="lifelines-row">
              ${Array.from(this.activeLifelines.entries())
                .map(([id, avail]) => {
                  const disabled = !avail || this.phase !== 'playing' || this.doubleDipActive || this.newsBlurActive;
                  return `<button class="life-btn" data-lifeline="${id}" ${disabled ? 'disabled' : ''}>${tc(ui.lifelines[id].short)}</button>`;
                })
                .join('')}
            </div>
            <div class="timer-cluster">
              <div class="timer-pill ${timerClass}">⏱ ${String(this.timeLeft).padStart(2, '0')}s</div>
              <button class="walk-btn" data-action="walk-away" ${this.phase !== 'playing' || this.doubleDipActive || this.tiersCleared === 0 ? 'disabled' : ''}>
                ${tc(ui.walkAway)} (${lockedPrize})
              </button>
            </div>
          </div>

          <div class="q-card">
            <div class="q-meta">
              <span class="q-tag">${tc(ui.questionProgress(this.currentTier, '$' + currentStep.prizeUsd.toLocaleString('en-US')))} · ${catLabel}</span>
              <span>${this.currentQ.id}${this.newsEventActive ? ' · 🔴 NEWS' : ''}</span>
            </div>
            <div class="q-text">${this.highlightKeywords(qLoc.question, this.currentQ.keywords)}</div>
            ${drawers.length > 0 ? `<div class="hint-drawer">${drawers.join('')}</div>` : ''}
          </div>

          ${confirmBar}
          ${explainBar}

          <div class="options-grid ${this.newsBlurActive ? 'news-blur' : ''}">
            ${this.displayOrder
              .map((origKey, idx) => {
                const visLabel = DISPLAY_LABELS[idx];
                const isElim = this.eliminated.has(origKey);
                const isSel = this.pendingChoice === origKey || this.lastPickedForDisplay === origKey;
                const showReveal = this.phase === 'explained';
                const cls = [
                  'opt-btn',
                  isElim ? 'eliminated' : '',
                  !showReveal && isSel ? 'selected' : '',
                  showReveal && origKey === this.currentQ!.correct ? 'correct' : '',
                  showReveal && isSel && origKey !== this.currentQ!.correct ? 'wrong' : '',
                ].join(' ');
                const dis = this.phase !== 'playing' || isElim || this.newsBlurActive;
                return `
                  <button class="${cls}" data-choice="${origKey}" ${dis ? 'disabled' : ''}>
                    <span class="opt-key">${visLabel}</span>
                    <span class="opt-txt">${this.escapeHtml(tc(qLoc.options[origKey]))}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>
        </div>
      `;
    }

    let modalHtml = '';
    if (this.phase === 'title') {
      modalHtml = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-kicker">PROPFIRMS DRAMA · 3D BROADCAST EDITION</div>
            <h1 class="modal-title">${tc(ui.showTitle)}</h1>
            <p class="modal-sub">${tc(ui.subtitle)}</p>
            <div style="font-size:12px;font-weight:700;color:var(--acc);margin-bottom:8px;font-family:var(--f-mono)">
              ${tc(ui.pickLoadout)} (${this.selectedLoadout.size}/4)
            </div>
            <div class="loadout-grid">
              ${ALL_LIFELINES.map((id) => {
                const picked = this.selectedLoadout.has(id);
                return `
                  <button class="loadout-item ${picked ? 'picked' : ''}" data-loadout="${id}">
                    <span class="loadout-name">${picked ? '✓ ' : ''}${tc(ui.lifelines[id].name)}</span>
                    <span class="loadout-desc">${tc(ui.lifelines[id].desc)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <div style="font-size:12px;color:var(--tx-3);margin-bottom:16px">${tc(ui.loadoutHint)}</div>
            <div class="actions-row" style="margin-top:0">
              <button class="primary-btn" data-action="start-game" style="padding:12px 24px;font-size:15px">${tc(ui.startBtn)}</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.phase === 'risk_choice') {
      modalHtml = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-kicker">MILESTONE 1 CLEARED · $50,000 LOCKED</div>
            <h2 class="modal-title">${tc(ui.riskModeTitle)}</h2>
            <p class="modal-sub">${tc(ui.riskModeDesc)}</p>
            <div class="risk-choice-grid">
              <button class="risk-card" data-risk="eod_safe">
                <div style="font-weight:700;font-size:15px;color:var(--ok);margin-bottom:6px">${tc(ui.eodTitle)}</div>
                <div style="font-size:13px;color:var(--tx-2);line-height:1.45">${tc(ui.eodDesc)}</div>
              </button>
              <button class="risk-card danger" data-risk="intraday_gambler">
                <div style="font-weight:700;font-size:15px;color:var(--warn);margin-bottom:6px">${tc(ui.gamblerTitle)}</div>
                <div style="font-size:13px;color:var(--tx-2);line-height:1.45">${tc(ui.gamblerDesc)}</div>
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (this.phase === 'gameover') {
      const rankObj = ui.ranks.find((r) => this.tiersCleared >= r.minTier) || ui.ranks[ui.ranks.length - 1];
      const isBreach = this.lastOutcome === 'breach';
      const stampCls = isBreach ? 'breach' : 'pass';
      const stampTxt = tc(
        this.lastOutcome === 'legend' ? ui.legendStamp : this.lastOutcome === 'walkaway' ? ui.payoutStamp : ui.breachStamp
      );
      const missedReasonText = this.getMissedReasonText();
      const correctReveal =
        isBreach && this.currentQ && qLoc
          ? `<div class="expl-box">
               <div style="color:var(--neg);font-weight:700;margin-bottom:6px">${tc(ui.breachClauseLabel)}: ${this.escapeHtml(missedReasonText)}</div>
               <div style="color:var(--ok);font-weight:700;margin-bottom:6px">✓ ${DISPLAY_LABELS[this.displayOrder.indexOf(this.currentQ.correct)]}. ${this.escapeHtml(tc(qLoc.options[this.currentQ.correct]))}</div>
               <div>${this.escapeHtml(tc(qLoc.explanation))}</div>
             </div>`
          : '';

      modalHtml = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <span class="stamp-badge ${stampCls}">${stampTxt}</span>
            <h2 class="modal-title">${tc(rankObj.title)}</h2>
            <div class="stats-row">
              <div class="stat-box">
                <div class="stat-lbl">${tc(ui.finalAllocation)}</div>
                <div class="stat-val" style="color:${isBreach ? 'var(--neg)' : 'var(--ok)'}">$${this.finalPrizeUsd.toLocaleString('en-US')}</div>
              </div>
              <div class="stat-box">
                <div class="stat-lbl">${tc(ui.tierReached)}</div>
                <div class="stat-val">${this.tiersCleared} / 15</div>
              </div>
              <div class="stat-box">
                <div class="stat-lbl">${tc(ui.shakenOutCount)}</div>
                <div class="stat-val" style="color:var(--warn)">${this.shakenOutCount}</div>
              </div>
            </div>
            ${this.badges.size > 0 ? `<div style="font-family:var(--f-mono);font-size:12px;color:var(--acc);margin-bottom:10px">${Array.from(this.badges).join('  •  ')}</div>` : ''}
            ${correctReveal}
            <div class="cta-strip">
              <div style="font-size:13px;color:var(--tx-2);flex:1;min-width:220px">${tc(ui.visitPfdSub)}</div>
              <a class="primary-btn" style="text-decoration:none" href="https://propfirmsdrama.com/?utm_source=millionaire3d&utm_medium=result_card" target="_blank" rel="noopener">${tc(ui.visitPfd)}</a>
            </div>
            <div class="actions-row">
              <button class="primary-btn" data-action="restart">${tc(ui.playAgain)}</button>
              <button class="ghost-btn" data-action="download-card">${tc(ui.downloadCard)}</button>
            </div>
          </div>
        </div>
      `;
    }

    this.hudRoot.innerHTML = topBar + ladderHtml + bannerHtml + flagsHtml + bottomDeck + modalHtml;
    this.bindEvents();
  }

  private bindEvents(): void {
    this.hudRoot.querySelectorAll<HTMLElement>('[data-lang]').forEach((btn) => {
      btn.onclick = () => {
        const nextLang = btn.dataset.lang as LangCode;
        if (nextLang === this.lang) return;
        this.lang = nextLang;
        this.syncHtmlLang();
        // Stop old-language voice immediately & re-read active question in matching voice!
        this.audio.stopVoice();
        if (this.phase === 'playing' && this.currentQ && !this.newsBlurActive && this.audio.readQuestionAloud) {
          this.audio.speakQuestion(
            this.currentQ.i18n[this.lang].question,
            this.lang,
            this.currentQ.i18n['zh-CN'].question
          );
        }
        this.render();
      };
    });

    this.hudRoot.querySelectorAll<HTMLElement>('[data-script]').forEach((btn) => {
      btn.onclick = () => {
        const nextScript = btn.dataset.script as ChineseScript;
        if (nextScript === this.script) return;
        this.script = nextScript;
        try {
          window.localStorage.setItem('pfd_millionaire_script', nextScript);
        } catch {
          // ignore storage restrictions
        }
        this.syncHtmlLang();
        this.render();
      };
    });

    this.hudRoot.querySelectorAll<HTMLElement>('[data-cam]').forEach((btn) => {
      btn.onclick = () => {
        this.studio.director.autoMode = false;
        this.studio.setCamera(btn.dataset.cam as CameraPreset, true);
        this.render();
      };
    });

    const camAuto = this.hudRoot.querySelector<HTMLElement>('[data-action="cam-auto"]');
    if (camAuto) {
      camAuto.onclick = () => {
        this.studio.director.autoMode = true;
        this.render();
      };
    }

    const ladderBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="toggle-ladder"]');
    if (ladderBtn) {
      ladderBtn.onclick = () => {
        this.mobileLadderOpen = !this.mobileLadderOpen;
        this.render();
      };
    }

    const cycleCamBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="cycle-cam"]');
    if (cycleCamBtn) {
      cycleCamBtn.onclick = () => {
        const order: (CameraPreset | 'AUTO')[] = ['AUTO', 'TWO_SHOT', 'HOST_CU', 'CONTESTANT_CU', 'OTS_DESK', 'CRANE_ORBIT'];
        const curKey = this.studio.director.autoMode ? 'AUTO' : this.studio.director.currentPreset;
        const nextIdx = (order.indexOf(curKey as CameraPreset | 'AUTO') + 1) % order.length;
        const next = order[nextIdx];
        if (next === 'AUTO') {
          this.studio.director.autoMode = true;
        } else {
          this.studio.director.autoMode = false;
          this.studio.setCamera(next, true);
        }
        this.render();
      };
    }

    const muteBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="toggle-mute"]');
    if (muteBtn) {
      muteBtn.onclick = () => {
        this.audio.setMuted(!this.audio.muted);
        this.render();
      };
    }

    const ttsBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="toggle-tts"]');
    if (ttsBtn) {
      ttsBtn.onclick = () => {
        this.audio.readQuestionAloud = !this.audio.readQuestionAloud;
        if (!this.audio.readQuestionAloud) {
          this.audio.stopVoice();
        } else if (this.phase === 'playing' && this.currentQ && !this.newsBlurActive) {
          this.audio.speakQuestion(
            this.currentQ.i18n[this.lang].question,
            this.lang,
            this.currentQ.i18n['zh-CN'].question
          );
        }
        this.render();
      };
    }

    this.hudRoot.querySelectorAll<HTMLElement>('[data-loadout]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.loadout as LifelineId;
        if (this.selectedLoadout.has(id)) {
          if (this.selectedLoadout.size > 1) this.selectedLoadout.delete(id);
        } else {
          if (this.selectedLoadout.size < 4) this.selectedLoadout.add(id);
        }
        this.render();
      };
    });

    const startBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="start-game"]');
    if (startBtn) startBtn.onclick = () => this.startGame();

    this.hudRoot.querySelectorAll<HTMLElement>('[data-choice]').forEach((btn) => {
      btn.onclick = () => this.onPickOption(btn.dataset.choice as ChoiceKey);
    });

    this.hudRoot.querySelectorAll<HTMLElement>('[data-lifeline]').forEach((btn) => {
      btn.onclick = () => this.useLifeline(btn.dataset.lifeline as LifelineId);
    });

    const walkBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="walk-away"]');
    if (walkBtn) walkBtn.onclick = () => this.walkAway();

    const cancelBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="cancel-confirm"]');
    if (cancelBtn) cancelBtn.onclick = () => this.cancelConfirmWindow();

    const lockBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="lock-now"]');
    if (lockBtn) lockBtn.onclick = () => this.lockFinalAnswer();

    const nextBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="next-tier"]');
    if (nextBtn) nextBtn.onclick = () => this.advanceAfterExplanation();

    this.hudRoot.querySelectorAll<HTMLElement>('[data-risk]').forEach((btn) => {
      btn.onclick = () => this.pickRiskMode(btn.dataset.risk as RiskMode);
    });

    const restartBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="restart"]');
    if (restartBtn) {
      restartBtn.onclick = () => {
        this.phase = 'title';
        this.audio.stopVoice();
        this.hostBanner.visible = false;
        this.complianceFlags = [];
        this.studio.setMood('idle');
        this.studio.setCamera('CRANE_ORBIT', true);
        this.render();
      };
    }

    const dlBtn = this.hudRoot.querySelector<HTMLElement>('[data-action="download-card"]');
    if (dlBtn) {
      dlBtn.onclick = () =>
        downloadResultCardPNG({
          outcome: this.lastOutcome,
          finalPrizeUsd: this.finalPrizeUsd,
          tiersCleared: this.tiersCleared,
          shakenOutCount: this.shakenOutCount,
          badges: Array.from(this.badges),
          breachReason: this.getMissedReasonText(),
          missedQuestionId: this.missedId,
          lang: this.lang,
          script: this.script,
        });
    }
  }
}

new MillionaireApp();
