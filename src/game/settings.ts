export type ShakeLevel = 'full' | 'reduced' | 'off';

export interface GameSettings {
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  shakeLevel: ShakeLevel;
  vibration: boolean;
  tutorialDone: boolean;
}

const KEYS = {
  sfx: 'bzm_sfx_vol',
  music: 'bzm_music_vol',
  shake: 'bzm_shake_level',
  vibration: 'bzm_vibration',
  tutorial: 'bzm_tutorial_done',
} as const;

export const DEFAULT_SETTINGS: GameSettings = {
  sfxVolume: 0.85,
  musicVolume: 0.24,
  shakeLevel: 'full',
  vibration: true,
  tutorialDone: false,
};

function clamp01(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function loadSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const rawSfx = localStorage.getItem(KEYS.sfx);
    const rawMusic = localStorage.getItem(KEYS.music);
    const rawShake = localStorage.getItem(KEYS.shake);
    const rawVib = localStorage.getItem(KEYS.vibration);
    const rawTut = localStorage.getItem(KEYS.tutorial);

    const shakeLevel: ShakeLevel =
      rawShake === 'reduced' || rawShake === 'off' ? rawShake : 'full';

    return {
      sfxVolume: rawSfx !== null ? clamp01(Number(rawSfx), DEFAULT_SETTINGS.sfxVolume) : DEFAULT_SETTINGS.sfxVolume,
      musicVolume:
        rawMusic !== null ? clamp01(Number(rawMusic), DEFAULT_SETTINGS.musicVolume) : DEFAULT_SETTINGS.musicVolume,
      shakeLevel,
      vibration: rawVib !== null ? rawVib === 'on' : DEFAULT_SETTINGS.vibration,
      tutorialDone: rawTut === '1',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEYS.sfx, String(clamp01(next.sfxVolume, DEFAULT_SETTINGS.sfxVolume)));
    localStorage.setItem(KEYS.music, String(clamp01(next.musicVolume, DEFAULT_SETTINGS.musicVolume)));
    localStorage.setItem(KEYS.shake, next.shakeLevel);
    localStorage.setItem(KEYS.vibration, next.vibration ? 'on' : 'off');
    localStorage.setItem(KEYS.tutorial, next.tutorialDone ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getShakeScale(level: ShakeLevel): number {
  if (level === 'off') return 0;
  if (level === 'reduced') return 0.4;
  return 1;
}
