import { AnnouncerType, PickupType, WeaponId } from './types';

const ANNOUNCER_CHORDS: Record<AnnouncerType, number[]> = {
  FIRST_BLOOD: [392, 523.25, 659.25],
  DOUBLE_KILL: [440, 554.37, 659.25, 880],
  TRIPLE_KILL: [493.88, 659.25, 783.99, 987.77],
  KILLING_SPREE: [440, 587.33, 739.99, 987.77],
  RAMPAGE: [523.25, 659.25, 783.99, 1046.5, 1318.5],
  UNSTOPPABLE: [587.33, 783.99, 987.77, 1174.66, 1567.98],
  GODLIKE: [659.25, 830.61, 987.77, 1318.5, 1661.22],
  SUPPLY_DROP: [349.23, 440, 523.25, 698.46],
  OVERDRIVE: [587.33, 739.99, 880, 1174.66],
  METEOR_STRIKE: [220, 207.65, 196, 174.61],
  LOW_GRAVITY: [329.63, 493.88, 659.25, 987.77],
  MIRROR_CONTROLS: [415.3, 392, 349.23, 311.13],
  GIANT_BULLETS: [220, 261.63, 329.63, 440],
  INVISIBLE: [311.13, 392, 466.16, 622.25],
  BOMB_RAIN: [233.08, 220, 196, 146.83],
  REGEN_ZONE: [392, 493.88, 587.33, 783.99],
  COMEBACK: [349.23, 523.25, 659.25, 880],
  WAVE_CLEAR: [392, 493.88, 587.33, 783.99, 987.77],
  ULTIMATE: [293.66, 440, 587.33, 880],
  LEVEL_UP: [523.25, 659.25, 783.99, 1046.5],
  BOSS_INCOMING: [146.83, 138.59, 130.81, 110],
};

const ANNOUNCER_LINES: Record<AnnouncerType, string> = {
  FIRST_BLOOD: 'First Blood!',
  DOUBLE_KILL: 'Double Kill!',
  TRIPLE_KILL: 'Triple Kill!',
  KILLING_SPREE: 'Killing Spree!',
  RAMPAGE: 'Rampage!',
  UNSTOPPABLE: 'Unstoppable!',
  GODLIKE: 'Godlike!',
  SUPPLY_DROP: 'Supply Drop incoming!',
  OVERDRIVE: 'Overdrive activated!',
  METEOR_STRIKE: 'Meteor Strike incoming!',
  LOW_GRAVITY: 'Low Gravity!',
  MIRROR_CONTROLS: 'Mirror Controls!',
  GIANT_BULLETS: 'Giant Bullets!',
  INVISIBLE: 'Ghost Protocol!',
  BOMB_RAIN: 'Bomb Rain!',
  REGEN_ZONE: 'Heal Storm!',
  COMEBACK: 'Comeback surge!',
  WAVE_CLEAR: 'Wave cleared!',
  ULTIMATE: 'Ultimate activated!',
  LEVEL_UP: 'Level up!',
  BOSS_INCOMING: 'Warning! Cyber Titan approaching!',
};

const BASS_PATTERN = [55, 55, 65.41, 55, 73.42, 55, 61.74, 65.41];
const ARP_PATTERN = [220, 261.63, 329.63, 392, 329.63, 261.63, 440, 392];
const LEAD_PATTERN = [440, 523.25, 659.25, 587.33, 523.25, 659.25, 783.99, 659.25];
const VICTORY_SEQ = [523.25, 659.25, 783.99, 1046.5];
const DEFEAT_SEQ = [392, 349.23, 311.13, 261.63];
const KILL_NOTES = [523.25, 659.25, 783.99, 1046.5];
const EMOTE_FREQS = [520, 780];
const RELOAD_OFFSETS = [0, 0.11];
const PICKUP_HP_FREQS = [440, 554.37, 659.25];
const PICKUP_SH_FREQS = [392, 587.33, 783.99];
const PICKUP_HEAVY_FREQS = [349.23, 523.25, 698.46, 1046.5];
const PICKUP_AMMO_FREQS = [329.63, 440, 523.25];

class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private sfxVolume = 0.85;
  private musicVolume = 0.24;
  private lowPower = false;
  private musicPlaying = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicIntensity = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private lastLowHpBeep = 0;
  private lastZoneZap = 0;
  private lastShotMs = 0;
  private lastExplosionMs = 0;
  private lastHitMs = 0;
  private lastBounceMs = 0;
  private activeSfxVoices = 0;

  public setLowPower(enabled: boolean): void {
    this.lowPower = enabled;
  }

  public setMusicIntensity(level: number): void {
    const next = Math.max(0, Math.min(1, level));
    const bucketChanged = Math.round(next * 4) !== Math.round(this.musicIntensity * 4);
    this.musicIntensity = next;
    if (this.musicPlaying && bucketChanged) {
      this.restartMusicInterval();
    }
  }

  private getMaxVoices(): number {
    return this.lowPower ? 6 : 14;
  }

  private trackVoice(src: OscillatorNode | AudioBufferSourceNode, nodes: AudioNode[]): void {
    this.activeSfxVoices++;
    src.onended = () => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch {
          // ignore
        }
      }
    };
  }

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
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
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

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setSfxVolume(value: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, value));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.025);
    }
  }

  public setMusicVolume(value: number): void {
    this.musicVolume = Math.max(0, Math.min(1, value));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.025);
    }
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
    const length = Math.floor(sampleRate * 0.5);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public playShot(weapon: WeaponId, volume = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastShotMs < (this.lowPower ? 55 : 28)) return;
    if (this.activeSfxVoices >= this.getMaxVoices()) return;
    this.lastShotMs = nowMs;

    const now = this.ctx.currentTime;
    const vol = Math.max(0.08, Math.min(1, volume));

    if (weapon === 'flamethrower') {
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(420 + Math.random() * 240, now);
        filter.Q.value = 1.1;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.16 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        this.trackVoice(src, [src, filter, gain]);
        src.start(now);
        src.stop(now + 0.15);
      }
      return;
    }

    if (weapon === 'lightning') {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'square';
      osc.frequency.setValueAtTime(1400 + Math.random() * 400, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      osc2.frequency.setValueAtTime(2400, now);
      osc2.frequency.exponentialRampToValueAtTime(600, now + 0.12);
      gain.gain.setValueAtTime(0.16 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.sfxGain);
      this.trackVoice(osc, [osc, osc2, gain]);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.19);
      osc2.stop(now + 0.19);
      return;
    }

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
      this.trackVoice(osc, [osc, filter, gain]);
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
        this.trackVoice(src, [src, filter, gain]);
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
      this.trackVoice(punch, [punch, pGain]);
      punch.start(now);
      punch.stop(now + 0.18);
    } else if (weapon === 'rocket') {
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
        this.trackVoice(src, [src, filter, gain]);
        src.start(now);
        src.stop(now + 0.44);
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
      this.trackVoice(thump, [thump, tGain]);
      thump.start(now);
      thump.stop(now + 0.31);
    } else if (weapon === 'railgun') {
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
      this.trackVoice(osc, [osc, high, gain]);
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
        this.trackVoice(src, [src, filter, ng]);
        src.start(now);
        src.stop(now + 0.16);
      }
    } else {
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
      this.trackVoice(osc, [osc, sub, gain]);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 0.27);
      sub.stop(now + 0.27);
    }
  }

  public playAbility(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playUltimate(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [196, 293.66, 440, 587.33];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2200, now + i * 0.05);
      osc.frequency.setValueAtTime(notes[i], now + i * 0.05);
      osc.frequency.exponentialRampToValueAtTime(notes[i] * 1.25, now + i * 0.05 + 0.35);
      gain.gain.setValueAtTime(0.16, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.4);
      osc.connect(f);
      f.connect(gain);
      gain.connect(this.sfxGain);
      this.trackVoice(osc, [osc, f, gain]);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.42);
    }
  }

  public playTeleport(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playExplosion(volume = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastExplosionMs < 70) return;
    if (this.activeSfxVoices >= this.getMaxVoices() + 2) return;
    this.lastExplosionMs = nowMs;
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
      this.trackVoice(src, [src, filter, gain]);
      src.start(now);
      src.stop(now + 0.46);
    }

    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(145, now);
    boom.frequency.exponentialRampToValueAtTime(26, now + 0.38);
    bGain.gain.setValueAtTime(0.48 * vol, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    boom.connect(bGain);
    bGain.connect(this.sfxGain);
    this.trackVoice(boom, [boom, bGain]);
    boom.start(now);
    boom.stop(now + 0.42);
  }

  public playGrenadeThrow(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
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
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playGrenadeBounce(volume = 0.6): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastBounceMs < 60 || this.activeSfxVoices >= this.getMaxVoices()) return;
    this.lastBounceMs = nowMs;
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
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playEmote(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < EMOTE_FREQS.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(EMOTE_FREQS[i], t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  public playHit(isKill = false): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (!isKill && (nowMs - this.lastHitMs < 45 || this.activeSfxVoices >= this.getMaxVoices())) return;
    if (!isKill) this.lastHitMs = nowMs;
    const now = this.ctx.currentTime;
    if (isKill) {
      // Punchy bass drop + ascending chime
      const drop = this.ctx.createOscillator();
      const dGain = this.ctx.createGain();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(180, now);
      drop.frequency.exponentialRampToValueAtTime(48, now + 0.22);
      dGain.gain.setValueAtTime(0.28, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      drop.connect(dGain);
      dGain.connect(this.sfxGain);
      this.trackVoice(drop, [drop, dGain]);
      drop.start(now);
      drop.stop(now + 0.25);

      for (let i = 0; i < KILL_NOTES.length; i++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.045;
        osc.frequency.setValueAtTime(KILL_NOTES[i], t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        this.trackVoice(osc, [osc, gain]);
        osc.start(t);
        osc.stop(t + 0.17);
      }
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
      this.trackVoice(osc, [osc, gain]);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public playAnnouncer(type: AnnouncerType): void {
    if (this.muted) return;
    if (this.ctx && this.sfxGain && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      const chord = ANNOUNCER_CHORDS[type] ?? ANNOUNCER_CHORDS.OVERDRIVE;
      for (let idx = 0; idx < chord.length; idx++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1800;
        const t = now + idx * 0.055;
        osc.frequency.setValueAtTime(chord[idx], t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        this.trackVoice(osc, [osc, filter, gain]);
        osc.start(t);
        osc.stop(t + 0.44);
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && !this.lowPower) {
      if (type !== 'LEVEL_UP' && type !== 'ULTIMATE') {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(ANNOUNCER_LINES[type] ?? '');
          utter.rate = 1.08;
          utter.pitch = 0.78;
          utter.volume = 0.8;
          window.speechSynthesis.speak(utter);
        } catch {
          // Ignore speech synthesis restrictions silently
        }
      }
    }
  }

  public playPickup(type: PickupType): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freqs =
      type === 'health'
        ? PICKUP_HP_FREQS
        : type === 'shield'
          ? PICKUP_SH_FREQS
          : type.startsWith('weapon_')
            ? PICKUP_HEAVY_FREQS
            : PICKUP_AMMO_FREQS;
    for (let idx = 0; idx < freqs.length; idx++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(freqs[idx], t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.17);
    }
  }

  public playDash(): void {
    if (!this.ctx || !this.sfxGain || this.muted || !this.noiseBuffer || this.ctx.state !== 'running') return;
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
    this.trackVoice(src, [src, filter, gain]);
    src.start(now);
    src.stop(now + 0.19);
  }

  public playBoostPad(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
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
    this.trackVoice(osc, [osc, filter, gain]);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playReload(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < RELOAD_OFFSETS.length; i++) {
      const offset = RELOAD_OFFSETS[i];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 520 : 880, now + offset);
      osc.frequency.exponentialRampToValueAtTime(i === 0 ? 280 : 620, now + offset + 0.05);
      gain.gain.setValueAtTime(0.11, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      this.trackVoice(osc, [osc, gain]);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    }
  }

  public maybePlayZoneZap(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    if (this.activeSfxVoices >= this.getMaxVoices()) return;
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
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public maybePlayLowHealthAlarm(hpRatio: number): void {
    if (
      !this.ctx ||
      !this.sfxGain ||
      this.muted ||
      this.ctx.state !== 'running' ||
      hpRatio <= 0 ||
      hpRatio > 0.25
    )
      return;
    if (this.activeSfxVoices >= this.getMaxVoices()) return;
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
    this.trackVoice(osc, [osc, gain]);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playVictory(won: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const seq = won ? VICTORY_SEQ : DEFEAT_SEQ;
    for (let idx = 0; idx < seq.length; idx++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(seq[idx], t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  private runMusicTick = (): void => {
    if (!this.musicPlaying || !this.ctx || !this.musicGain) return;
    if (!this.muted && this.ctx.state === 'running' && (typeof document === 'undefined' || !document.hidden)) {
      const now = this.ctx.currentTime;
      const step = this.musicStep % 16;
      const bassFreq = BASS_PATTERN[Math.floor(step / 2) % BASS_PATTERN.length];
      const intensity = this.musicIntensity;

      if (step % 2 === 0) {
        const bOsc = this.ctx.createOscillator();
        const bFilter = this.ctx.createBiquadFilter();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(480 + intensity * 580, now);
        bFilter.frequency.exponentialRampToValueAtTime(140, now + 0.15);
        bGain.gain.setValueAtTime(0.22 + intensity * 0.08, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(this.musicGain);
        bOsc.onended = () => {
          bOsc.disconnect();
          bFilter.disconnect();
          bGain.disconnect();
        };
        bOsc.start(now);
        bOsc.stop(now + 0.18);
      }

      if (step % 4 === 0 || (intensity > 0.65 && step % 4 === 2)) {
        const kOsc = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(125 + intensity * 25, now);
        kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
        kGain.gain.setValueAtTime(0.3 + intensity * 0.08, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        kOsc.connect(kGain);
        kGain.connect(this.musicGain);
        kOsc.onended = () => {
          kOsc.disconnect();
          kGain.disconnect();
        };
        kOsc.start(now);
        kOsc.stop(now + 0.14);
      }

      if (!this.lowPower && step % 2 === 1) {
        const aFreq = ARP_PATTERN[(step + Math.floor(this.musicStep / 16)) % ARP_PATTERN.length];
        const aOsc = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        aOsc.type = intensity > 0.5 ? 'sawtooth' : 'triangle';
        aOsc.frequency.setValueAtTime(aFreq, now);
        aGain.gain.setValueAtTime(0.08 + intensity * 0.04, now);
        aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        aOsc.connect(aGain);
        aGain.connect(this.musicGain);
        aOsc.onended = () => {
          aOsc.disconnect();
          aGain.disconnect();
        };
        aOsc.start(now);
        aOsc.stop(now + 0.11);
      }

      // Dynamic high-intensity lead near match end
      if (!this.lowPower && intensity >= 0.6 && step % 4 === 1) {
        const lFreq = LEAD_PATTERN[Math.floor(step / 2) % LEAD_PATTERN.length];
        const lOsc = this.ctx.createOscillator();
        const lGain = this.ctx.createGain();
        lOsc.type = 'square';
        lOsc.frequency.setValueAtTime(lFreq, now);
        lGain.gain.setValueAtTime(0.045 * intensity, now);
        lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        lOsc.connect(lGain);
        lGain.connect(this.musicGain);
        lOsc.onended = () => {
          lOsc.disconnect();
          lGain.disconnect();
        };
        lOsc.start(now);
        lOsc.stop(now + 0.15);
      }

      if (!this.lowPower && this.noiseBuffer && step % 2 === 1) {
        const hSrc = this.ctx.createBufferSource();
        hSrc.buffer = this.noiseBuffer;
        const hFilter = this.ctx.createBiquadFilter();
        hFilter.type = 'highpass';
        hFilter.frequency.value = 6500;
        const hGain = this.ctx.createGain();
        hGain.gain.setValueAtTime(0.045 + intensity * 0.03, now);
        hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        hSrc.connect(hFilter);
        hFilter.connect(hGain);
        hGain.connect(this.musicGain);
        hSrc.onended = () => {
          hSrc.disconnect();
          hFilter.disconnect();
          hGain.disconnect();
        };
        hSrc.start(now);
        hSrc.stop(now + 0.045);
      }
    }
    this.musicStep++;
  };

  private restartMusicInterval(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
    }
    const intervalMs = Math.round(114 - this.musicIntensity * 24); // 114ms -> 90ms at peak tension
    this.musicTimer = window.setInterval(this.runMusicTick, intervalMs);
  }

  public startMusic(): void {
    if (this.musicPlaying) return;
    this.unlock();
    if (!this.ctx || !this.musicGain) return;
    this.musicPlaying = true;
    this.musicStep = 0;
    this.musicIntensity = 0;
    this.runMusicTick();
    this.restartMusicInterval();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.musicIntensity = 0;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }
}

export const gameAudio = new GameAudio();
