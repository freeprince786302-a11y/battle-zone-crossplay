import { AnnouncerType, PickupType, WeaponId } from './types';

class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private musicPlaying = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private lastLowHpBeep = 0;
  private lastZoneZap = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.74;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.88;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.2;
      this.musicGain.connect(this.masterGain);

      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.74, this.ctx.currentTime, 0.03);
    }
    if (this.muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    return this.muted;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public playShot(weapon: WeaponId, volume = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.08, Math.min(1, volume));

    if (weapon === 'rifle') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920 + Math.random() * 80, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
      gain.gain.setValueAtTime(0.18 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, now);
      filter.frequency.exponentialRampToValueAtTime(600, now + 0.09);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (weapon === 'shotgun') {
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(750, now);
        filter.Q.value = 0.8;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.42 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.22);
      }
      const punch = this.ctx.createOscillator();
      const pGain = this.ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(190, now);
      punch.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      pGain.gain.setValueAtTime(0.36 * vol, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      punch.connect(pGain);
      pGain.connect(this.sfxGain);
      punch.start(now);
      punch.stop(now + 0.18);
    } else if (weapon === 'rocket') {
      // Heavy thruster whoosh + deep launch thump
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(320, now);
        filter.frequency.exponentialRampToValueAtTime(1100, now + 0.18);
        filter.frequency.exponentialRampToValueAtTime(220, now + 0.42);
        filter.Q.value = 0.9;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.4 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.46);
      }
      const thump = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(160, now);
      thump.frequency.exponentialRampToValueAtTime(38, now + 0.28);
      tGain.gain.setValueAtTime(0.44 * vol, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      thump.connect(tGain);
      tGain.connect(this.sfxGain);
      thump.start(now);
      thump.stop(now + 0.31);
    } else if (weapon === 'railgun') {
      // Crisp supersonic electric crack + harmonic ring
      const osc = this.ctx.createOscillator();
      const high = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      high.type = 'sine';
      osc.frequency.setValueAtTime(1800, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.32);
      high.frequency.setValueAtTime(3200, now);
      high.frequency.exponentialRampToValueAtTime(480, now + 0.24);
      gain.gain.setValueAtTime(0.28 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      high.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      high.start(now);
      osc.stop(now + 0.36);
      high.stop(now + 0.36);
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1800;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.28 * vol, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        src.connect(filter);
        filter.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.16);
      }
    } else {
      // Plasma resonant orb
      const osc = this.ctx.createOscillator();
      const sub = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      sub.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.24);
      sub.frequency.setValueAtTime(240, now);
      sub.frequency.exponentialRampToValueAtTime(75, now + 0.24);
      gain.gain.setValueAtTime(0.28 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      sub.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 0.27);
      sub.stop(now + 0.27);
    }
  }

  public playExplosion(volume = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.12, Math.min(1, volume));

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(80, now + 0.48);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.48 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.52);
    }

    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(145, now);
    boom.frequency.exponentialRampToValueAtTime(26, now + 0.4);
    bGain.gain.setValueAtTime(0.48 * vol, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    boom.connect(bGain);
    bGain.connect(this.sfxGain);
    boom.start(now);
    boom.stop(now + 0.44);
  }

  public playGrenadeThrow(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playGrenadeBounce(volume = 0.6): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1050 + Math.random() * 200, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
    gain.gain.setValueAtTime(0.09 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playEmote(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [520, 780].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  public playHit(isKill = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (isKill) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.045);
        gain.gain.setValueAtTime(0.16, now + i * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.16);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.17);
      });
    } else {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(700, now + 0.04);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public playAnnouncer(type: AnnouncerType): void {
    if (this.muted) return;
    // 1. Arcade horn/chord fanfare via Web Audio
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime;
      const chords: Record<AnnouncerType, number[]> = {
        FIRST_BLOOD: [392, 523.25, 659.25],
        DOUBLE_KILL: [440, 554.37, 659.25, 880],
        TRIPLE_KILL: [493.88, 659.25, 783.99, 987.77],
        RAMPAGE: [523.25, 659.25, 783.99, 1046.5, 1318.5],
        SUPPLY_DROP: [349.23, 440, 523.25, 698.46],
        OVERDRIVE: [587.33, 739.99, 880, 1174.66],
        METEOR_STRIKE: [220, 207.65, 196, 174.61],
        LEVEL_UP: [523.25, 659.25, 783.99, 1046.5],
      };
      chords[type].forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1800;
        const t = now + idx * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    }

    // 2. Crisp Web Speech API announcer voice (best-effort)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const lines: Record<AnnouncerType, string> = {
        FIRST_BLOOD: 'First Blood!',
        DOUBLE_KILL: 'Double Kill!',
        TRIPLE_KILL: 'Triple Kill!',
        RAMPAGE: 'Rampage!',
        SUPPLY_DROP: 'Supply Drop incoming!',
        OVERDRIVE: 'Overdrive activated!',
        METEOR_STRIKE: 'Meteor Strike incoming!',
        LEVEL_UP: 'Level up!',
      };
      if (type !== 'LEVEL_UP') {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(lines[type]);
          utter.rate = 1.08;
          utter.pitch = 0.78;
          utter.volume = 0.85;
          window.speechSynthesis.speak(utter);
        } catch {
          // Ignore speech synthesis restrictions silently
        }
      }
    }
  }

  public playPickup(type: PickupType): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs =
      type === 'health'
        ? [440, 554.37, 659.25]
        : type === 'shield'
        ? [392, 587.33, 783.99]
        : type === 'weapon_rocket' || type === 'weapon_railgun'
        ? [349.23, 523.25, 698.46, 1046.5]
        : [329.63, 440, 523.25];
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playDash(): void {
    if (!this.ctx || !this.sfxGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  public playBoostPad(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playReload(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.11].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 520 : 880, now + offset);
      osc.frequency.exponentialRampToValueAtTime(i === 0 ? 280 : 620, now + offset + 0.05);
      gain.gain.setValueAtTime(0.11, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  public maybePlayZoneZap(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastZoneZap < 550) return;
    this.lastZoneZap = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(320, now + 0.06);
    osc.frequency.linearRampToValueAtTime(95, now + 0.14);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public maybePlayLowHealthAlarm(hpRatio: number): void {
    if (!this.ctx || !this.sfxGain || this.muted || hpRatio <= 0 || hpRatio > 0.25) return;
    const now = performance.now();
    if (now - this.lastLowHpBeep < 1150) return;
    this.lastLowHpBeep = now;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.12);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playVictory(won: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const seq = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13, 261.63];
    seq.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public startMusic(): void {
    if (this.musicPlaying) return;
    this.unlock();
    if (!this.ctx || !this.musicGain) return;
    this.musicPlaying = true;
    this.musicStep = 0;

    const bassPattern = [55, 55, 65.41, 55, 73.42, 55, 61.74, 65.41];
    const arpPattern = [220, 261.63, 329.63, 392, 329.63, 261.63, 440, 392];

    const tick = () => {
      if (!this.musicPlaying || !this.ctx || !this.musicGain) return;
      if (!this.muted && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const step = this.musicStep % 16;
        const bassFreq = bassPattern[Math.floor(step / 2) % bassPattern.length];

        if (step % 2 === 0) {
          const bOsc = this.ctx.createOscillator();
          const bFilter = this.ctx.createBiquadFilter();
          const bGain = this.ctx.createGain();
          bOsc.type = 'sawtooth';
          bOsc.frequency.setValueAtTime(bassFreq, now);
          bFilter.type = 'lowpass';
          bFilter.frequency.setValueAtTime(520, now);
          bFilter.frequency.exponentialRampToValueAtTime(140, now + 0.16);
          bGain.gain.setValueAtTime(0.24, now);
          bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          bOsc.connect(bFilter);
          bFilter.connect(bGain);
          bGain.connect(this.musicGain);
          bOsc.start(now);
          bOsc.stop(now + 0.19);
        }

        if (step % 4 === 0) {
          const kOsc = this.ctx.createOscillator();
          const kGain = this.ctx.createGain();
          kOsc.type = 'sine';
          kOsc.frequency.setValueAtTime(125, now);
          kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
          kGain.gain.setValueAtTime(0.32, now);
          kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          kOsc.connect(kGain);
          kGain.connect(this.musicGain);
          kOsc.start(now);
          kOsc.stop(now + 0.14);
        }

        if (step % 2 === 1) {
          const aFreq = arpPattern[(step + Math.floor(this.musicStep / 16)) % arpPattern.length];
          const aOsc = this.ctx.createOscillator();
          const aGain = this.ctx.createGain();
          aOsc.type = 'triangle';
          aOsc.frequency.setValueAtTime(aFreq, now);
          aGain.gain.setValueAtTime(0.09, now);
          aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          aOsc.connect(aGain);
          aGain.connect(this.musicGain);
          aOsc.start(now);
          aOsc.stop(now + 0.12);
        }

        if (this.noiseBuffer && step % 2 === 1) {
          const hSrc = this.ctx.createBufferSource();
          hSrc.buffer = this.noiseBuffer;
          const hFilter = this.ctx.createBiquadFilter();
          hFilter.type = 'highpass';
          hFilter.frequency.value = 6500;
          const hGain = this.ctx.createGain();
          hGain.gain.setValueAtTime(0.045, now);
          hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
          hSrc.connect(hFilter);
          hFilter.connect(hGain);
          hGain.connect(this.musicGain);
          hSrc.start(now);
          hSrc.stop(now + 0.045);
        }
      }
      this.musicStep++;
    };

    tick();
    this.musicTimer = window.setInterval(tick, 114);
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const gameAudio = new GameAudio();
