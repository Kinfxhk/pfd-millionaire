import type { LangCode } from '../types';
import voiceManifest from '../data/voice_lines.json';

export type SfxName =
  | 'crowd_cheer_big'
  | 'crowd_applause'
  | 'crowd_gasp_boo'
  | 'crowd_walkaway'
  | 'crowd_murmur'
  | 'final_lock'
  | 'red_news_alarm'
  | 'fifty_fifty'
  | 'breach_slam'
  | 'lifeline_chime';

export type MusicPhase = 'bed_phase1' | 'bed_phase2' | 'bed_phase3' | null;

interface VoiceLineEntry {
  id: string;
  speaker: string;
  emotion: string;
  'zh-HK': string;
  'zh-CN': string;
  en: string;
}

const VOICE_MAP = new Map<string, VoiceLineEntry>();
for (const entry of voiceManifest.lines as VoiceLineEntry[]) {
  VOICE_MAP.set(entry.id, entry);
}

export class AudioBroadcast {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private ampBuf: Uint8Array<ArrayBuffer> | null = null;
  private currentVoiceEl: HTMLAudioElement | null = null;
  private currentMusicEl: HTMLAudioElement | null = null;
  private currentMusicKey: MusicPhase = null;
  private sfxCache = new Map<SfxName, HTMLAudioElement>();

  public muted = false;
  public readQuestionAloud = true;
  private base = import.meta.env.BASE_URL || './';
  private speakingFallback = false;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 128;
        this.ampBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.currentMusicEl) this.currentMusicEl.muted = m;
    if (this.currentVoiceEl) this.currentVoiceEl.muted = m;
    if (m && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      this.speakingFallback = false;
    }
  }

  public playSfx(name: SfxName, volume = 0.72): void {
    if (this.muted) return;
    this.unlock();
    const url = `${this.base}audio/sfx/${name}.mp3`;
    let el = this.sfxCache.get(name);
    if (!el) {
      el = new Audio(url);
      el.preload = 'auto';
      this.sfxCache.set(name, el);
    }
    const clone = el.cloneNode(true) as HTMLAudioElement;
    clone.volume = volume;
    clone.play().catch(() => {
      // Subtle Web Audio fallback tone if mp3 missing
      this.playSynthTone(name === 'breach_slam' ? 95 : 520, 0.14, 0.12);
    });
  }

  public setMusic(phase: MusicPhase): void {
    if (this.currentMusicKey === phase) return;
    this.currentMusicKey = phase;
    if (this.currentMusicEl) {
      const old = this.currentMusicEl;
      old.pause();
      old.currentTime = 0;
      this.currentMusicEl = null;
    }
    if (!phase) return;
    const el = new Audio(`${this.base}audio/music/${phase}.mp3`);
    el.loop = true;
    el.volume = 0.28;
    el.muted = this.muted;
    el.play().catch(() => {});
    this.currentMusicEl = el;
  }

  /**
   * Millisecond-accurate countdown tick & escalating Lub-Dub heartbeat via Web Audio API
   */
  public playCountdownTick(secondsLeft: number): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    if (secondsLeft <= 5 && secondsLeft > 0) {
      // Double heartbeat Lub-Dub + sharp high clock click
      this.scheduleHeartbeat(now, 58, 0.36);
      this.scheduleHeartbeat(now + 0.19, 46, 0.24);
      this.playSynthTone(960 + (5 - secondsLeft) * 90, 0.045, 0.13);
    } else if (secondsLeft <= 15 && secondsLeft > 5) {
      // Crisp TV quiz pendulum tick
      this.playSynthTone(secondsLeft % 2 === 0 ? 740 : 620, 0.035, 0.085);
    }
  }

  private scheduleHeartbeat(when: number, freq: number, gainVal: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, when + 0.16);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(gainVal, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.18);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(when);
    osc.stop(when + 0.2);
  }

  private playSynthTone(freq: number, dur: number, vol: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public stopVoice(): void {
    if (this.currentVoiceEl) {
      this.currentVoiceEl.pause();
      this.currentVoiceEl.currentTime = 0;
      this.currentVoiceEl = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.speakingFallback = false;
  }

  /**
   * Plays pre-baked MiniMax Speech-2.8 voice clip for (lang, lineId).
   * Falls back cleanly to native SpeechSynthesis if a pre-baked file is absent.
   */
  public playVoiceLine(lineId: string, lang: LangCode): string {
    const entry = VOICE_MAP.get(lineId);
    const text = entry ? entry[lang] : '';
    if (this.muted) return text;

    this.unlock();
    this.stopVoice();

    const url = `${this.base}audio/voice/${lang}/${lineId}.mp3`;
    const el = new Audio(url);
    el.crossOrigin = 'anonymous';
    el.volume = 0.95;
    el.muted = this.muted;
    this.currentVoiceEl = el;

    // Hook into Web Audio Analyser for real-time 3D host lip/head sync!
    if (this.ctx && this.analyser) {
      try {
        const src = this.ctx.createMediaElementSource(el);
        src.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      } catch {
        // Already connected or CORS restricted
      }
    }

    el.play().catch(() => {
      if (text) this.speakTextFallback(text, lang);
    });

    return text;
  }

  public speakQuestion(text: string, lang: LangCode): void {
    if (this.muted || !this.readQuestionAloud) return;
    if (!('speechSynthesis' in window)) return;
    // Wait briefly so host voice line isn't cut off immediately if already playing
    if (this.currentVoiceEl && !this.currentVoiceEl.paused && !this.currentVoiceEl.ended) {
      this.currentVoiceEl.addEventListener(
        'ended',
        () => {
          if (!this.muted && this.readQuestionAloud) this.speakTextFallback(text, lang, 1.05);
        },
        { once: true }
      );
      return;
    }
    this.speakTextFallback(text, lang, 1.05);
  }

  private speakTextFallback(text: string, lang: LangCode, rate = 1.02): void {
    if (!('speechSynthesis' in window) || this.muted) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    const targetLocale = lang === 'zh-HK' ? 'zh-HK' : lang === 'zh-CN' ? 'zh-CN' : 'en-US';
    utt.lang = targetLocale;
    utt.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLocale.slice(0, 2).toLowerCase()));
    if (match) utt.voice = match;
    utt.onstart = () => {
      this.speakingFallback = true;
    };
    utt.onend = () => {
      this.speakingFallback = false;
    };
    utt.onerror = () => {
      this.speakingFallback = false;
    };
    window.speechSynthesis.speak(utt);
  }

  /**
   * Returns 0..1 instantaneous voice amplitude to animate the 3D Host head/jaw
   */
  public getVoiceAmplitude(): number {
    if (this.muted) return 0;
    if (this.speakingFallback) {
      return 0.35 + Math.abs(Math.sin(performance.now() * 0.014)) * 0.45;
    }
    if (!this.currentVoiceEl || this.currentVoiceEl.paused || this.currentVoiceEl.ended) return 0;
    if (this.analyser && this.ampBuf) {
      this.analyser.getByteFrequencyData(this.ampBuf);
      let sum = 0;
      for (let i = 0; i < this.ampBuf.length; i++) sum += this.ampBuf[i];
      return Math.min(1, sum / (this.ampBuf.length * 95));
    }
    return 0.45;
  }

  public getLineText(lineId: string, lang: LangCode): string {
    return VOICE_MAP.get(lineId)?.[lang] || '';
  }
}
