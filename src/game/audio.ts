import type { GameEventType } from './types';

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private noise(duration: number, filterFreq: number, volume: number, q = 1.2, delay = 0): void {
    if (this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  public play(event: GameEventType): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const jitter = 0.92 + Math.random() * 0.16;

    switch (event) {
      case 'whoosh':
        this.noise(0.09, 620 * jitter, 0.09, 1.1);
        this.tone(240 * jitter, 110, 0.08, 'triangle', 0.05);
        break;
      case 'hit_light':
        this.noise(0.08, 1200 * jitter, 0.16, 0.9);
        this.tone(260 * jitter, 90, 0.07, 'square', 0.1);
        break;
      case 'hit_medium':
        this.noise(0.11, 900 * jitter, 0.22, 0.8);
        this.tone(210 * jitter, 62, 0.11, 'sawtooth', 0.13);
        break;
      case 'hit_heavy':
        this.noise(0.18, 600 * jitter, 0.28, 0.65);
        this.tone(180 * jitter, 42, 0.19, 'sawtooth', 0.18);
        this.tone(420 * jitter, 120, 0.1, 'square', 0.08);
        break;
      case 'block':
        this.tone(520 * jitter, 240, 0.08, 'square', 0.11);
        this.noise(0.07, 1900, 0.1, 2.2);
        break;
      case 'dash':
        this.noise(0.11, 880, 0.1, 1.8);
        this.tone(170, 290, 0.07, 'triangle', 0.05);
        break;
      case 'jump':
        this.tone(160 * jitter, 420 * jitter, 0.11, 'square', 0.06);
        break;
      case 'land':
        this.tone(110, 48, 0.08, 'triangle', 0.08);
        this.noise(0.05, 340, 0.06, 0.8);
        break;
      case 'special':
        this.tone(280, 680, 0.18, 'sawtooth', 0.11);
        this.noise(0.18, 1250, 0.14, 1.0);
        break;
      case 'fireball':
        this.noise(0.22, 950, 0.16, 1.1);
        this.tone(560, 180, 0.22, 'sawtooth', 0.12);
        break;
      case 'shadow_wave':
        this.noise(0.24, 480, 0.15, 1.4);
        this.tone(220, 75, 0.24, 'sawtooth', 0.12);
        break;
      case 'super_flash':
        this.tone(140, 620, 0.28, 'sawtooth', 0.18);
        this.tone(220, 880, 0.34, 'square', 0.11, 0.05);
        this.noise(0.32, 1600, 0.18, 0.8);
        break;
      case 'blink':
        this.noise(0.14, 2100, 0.13, 2.2);
        this.tone(680, 130, 0.14, 'triangle', 0.09);
        break;
      case 'telegraph':
        this.tone(220, 480, 0.16, 'triangle', 0.08);
        break;
      case 'round_start':
        this.tone(330, 330, 0.12, 'square', 0.09);
        this.tone(440, 440, 0.16, 'square', 0.09, 0.12);
        break;
      case 'fight':
        this.tone(523, 784, 0.18, 'square', 0.13);
        this.tone(784, 1046, 0.22, 'sawtooth', 0.09, 0.07);
        this.noise(0.14, 1400, 0.1, 1.0);
        break;
      case 'ko':
        this.tone(190, 48, 0.48, 'sawtooth', 0.22);
        this.noise(0.45, 520, 0.22, 0.6);
        this.tone(392, 130, 0.4, 'square', 0.11, 0.06);
        break;
      case 'victory':
        this.tone(392, 392, 0.14, 'square', 0.11, 0);
        this.tone(523, 523, 0.14, 'square', 0.11, 0.14);
        this.tone(659, 659, 0.14, 'square', 0.11, 0.28);
        this.tone(784, 784, 0.42, 'square', 0.13, 0.42);
        break;
      case 'defeat':
        this.tone(294, 277, 0.2, 'sawtooth', 0.11, 0);
        this.tone(247, 233, 0.22, 'sawtooth', 0.11, 0.2);
        this.tone(196, 130, 0.46, 'sawtooth', 0.14, 0.42);
        break;
    }
  }
}

export const arcadeAudio = new ArcadeAudio();
