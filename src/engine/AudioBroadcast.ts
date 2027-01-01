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
  private playingSfx = new Set<HTMLAudioElement>();

  public muted = false;
  public readQuestionAloud = true;
  private base = import.meta.env.BASE_URL || './';
  private speakingFallback = false;
  private cachedVoices: SpeechSynthesisVoice[] = [];

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const refresh = () => {
        this.cachedVoices = window.speechSynthesis.getVoices() || [];
      };
      refresh();
      window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    }
  }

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
    if (m) {
      this.stopVoice();
      for (const el of this.playingSfx) el.pause();
      this.playingSfx.clear();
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
    this.playingSfx.add(clone);
    clone.onended = () => this.playingSfx.delete(clone);
    const onFailure = () => {
      if (!this.playingSfx.delete(clone)) return;
      // Subtle Web Audio fallback tone if mp3 missing
      this.playSynthTone(name === 'breach_slam' ? 95 : 520, 0.14, 0.12);
    };
    clone.onerror = onFailure;
    clone.play().catch(onFailure);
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
      // Pausing a pending play() can reject after a new voice has taken over.
      if (this.currentVoiceEl === el && text) this.speakTextFallback(text, lang);
    });

    return text;
  }

  public speakQuestion(text: string, lang: LangCode, mandarinFallbackText?: string): void {
    if (this.muted || !this.readQuestionAloud) return;
    if (!('speechSynthesis' in window)) return;
    const doSpeak = () => {
      if (this.muted || !this.readQuestionAloud) return;
      this.speakTextFallback(text, lang, 1.03, mandarinFallbackText);
    };
    // Wait briefly so host voice line isn't cut off immediately if already playing
    const voice = this.currentVoiceEl;
    if (voice && !voice.paused && !voice.ended) {
      voice.addEventListener('ended', () => {
        if (this.currentVoiceEl === voice) doSpeak();
      }, { once: true });
      return;
    }
    doSpeak();
  }

  private pickVoiceForLang(lang: LangCode): SpeechSynthesisVoice | undefined {
    const voices = this.cachedVoices.length ? this.cachedVoices : window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return undefined;
    if (lang === 'zh-HK') {
      // Strictly match Cantonese ONLY — NEVER accidentally pick zh-CN Mandarin to read Cantonese colloquial text!
      return (
        voices.find((v) => /zh[-_](hk|hant[-_]hk)|yue/i.test(v.lang)) ||
        voices.find((v) => /cantonese|sin-?ji|wanlung|hiumaan|hiugaai|香港|粵/i.test(v.name))
      );
    }
    if (lang === 'zh-CN') {
      return (
        voices.find((v) => /zh[-_](cn|hans|sg)/i.test(v.lang)) ||
        voices.find((v) => /zh[-_]tw/i.test(v.lang)) ||
        voices.find((v) => /ting-?ting|meijia|yunjian|yunxi|mandarin|普通话|國語/i.test(v.name))
      );
    }
    return (
      voices.find((v) => /^en[-_]us/i.test(v.lang)) ||
      voices.find((v) => /^en[-_]/i.test(v.lang))
    );
  }

  private speakTextFallback(text: string, lang: LangCode, rate = 1.02, mandarinFallbackText?: string): void {
    if (!('speechSynthesis' in window) || this.muted) return;
    window.speechSynthesis.cancel();
    const match = this.pickVoiceForLang(lang);
    // If zh-HK Cantonese TTS voice is unavailable on this browser, gracefully speak the written Mandarin version with zh-CN voice rather than mispronouncing Cantonese slang in Mandarin!
    let effectiveLang = lang;
    let effectiveText = text;
    let voice = match;
    if (lang === 'zh-HK' && !match && mandarinFallbackText) {
      const mand = this.pickVoiceForLang('zh-CN');
      if (mand) {
        effectiveLang = 'zh-CN';
        effectiveText = mandarinFallbackText;
        voice = mand;
      }
    }
    const utt = new SpeechSynthesisUtterance(effectiveText);
    utt.lang = effectiveLang === 'zh-HK' ? 'zh-HK' : effectiveLang === 'zh-CN' ? 'zh-CN' : 'en-US';
    utt.rate = rate;
    if (voice) utt.voice = voice;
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
