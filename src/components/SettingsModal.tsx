import React, { useEffect } from 'react';
import { RotateCcw, Settings, Smartphone, Volume2, Music, X, Activity } from 'lucide-react';
import { GameSettings, ShakeLevel } from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onReplayTutorial: () => void;
  onClose: () => void;
}

const SHAKE_OPTIONS: { id: ShakeLevel; label: string }[] = [
  { id: 'full', label: 'Full' },
  { id: 'reduced', label: 'Reduced' },
  { id: 'off', label: 'Off' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onReplayTutorial,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sfxPct = Math.round(settings.sfxVolume * 100);
  const musicPct = Math.round(settings.musicVolume * 100);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 pt-safe pb-safe pl-safe pr-safe backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl bg-slate-900/95 text-slate-100 ring-1 ring-white/15"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-lg font-extrabold tracking-wide text-white">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-4">
          {/* Audio sliders */}
          <div className="flex flex-col gap-3 rounded-xl bg-slate-950/70 p-3 ring-1 ring-white/10">
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-slate-200">
                  <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                  SFX Volume
                </span>
                <span className="font-mono-num text-cyan-300">{sfxPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={sfxPct}
                onChange={(e) =>
                  onChange({ ...settings, sfxVolume: Number(e.target.value) / 100 })
                }
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-slate-200">
                  <Music className="h-3.5 w-3.5 text-fuchsia-400" />
                  Music Volume
                </span>
                <span className="font-mono-num text-fuchsia-300">{musicPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={musicPct}
                onChange={(e) =>
                  onChange({ ...settings, musicVolume: Number(e.target.value) / 100 })
                }
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-fuchsia-400"
              />
            </label>
          </div>

          {/* Feel & Accessibility */}
          <div className="flex flex-col gap-3 rounded-xl bg-slate-950/70 p-3 ring-1 ring-white/10">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Activity className="h-3.5 w-3.5 text-amber-400" />
                Screen Shake
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SHAKE_OPTIONS.map((opt) => {
                  const active = settings.shakeLevel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...settings, shakeLevel: opt.id })}
                      className={`h-8 rounded-lg text-xs font-bold transition-colors active:scale-95 ${
                        active
                          ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/60'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                Vibration / Haptics
              </span>
              <button
                type="button"
                onClick={() => onChange({ ...settings, vibration: !settings.vibration })}
                className={`h-8 min-w-[68px] rounded-lg px-3 text-xs font-extrabold transition-colors active:scale-95 ${
                  settings.vibration
                    ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/60'
                    : 'bg-slate-900 text-slate-400 ring-1 ring-white/10'
                }`}
              >
                {settings.vibration ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onReplayTutorial}
            className="flex h-10 items-center justify-center gap-2 rounded-xl bg-slate-800 text-xs font-bold text-cyan-200 ring-1 ring-cyan-400/35 hover:bg-slate-700 active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay Tutorial
          </button>
        </div>
      </div>
    </div>
  );
};
