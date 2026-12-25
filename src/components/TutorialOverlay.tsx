import React from 'react';
import { Check, Crosshair, Move, Sparkles, Wind, X } from 'lucide-react';

export interface TutorialProgress {
  moved: boolean;
  fired: boolean;
  dashed: boolean;
  ability: boolean;
}

interface TutorialOverlayProps {
  progress: TutorialProgress;
  isTouch: boolean;
  onSkip: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  progress,
  isTouch,
  onSkip,
}) => {
  const steps = [
    {
      id: 'moved',
      done: progress.moved,
      label: 'Move',
      hint: isTouch ? 'Drag the left stick' : 'Use W A S D or arrows',
      icon: Move,
      color: '#38bdf8',
    },
    {
      id: 'fired',
      done: progress.fired,
      label: 'Aim & Fire',
      hint: isTouch ? 'Hold or drag FIRE' : 'Aim mouse & click',
      icon: Crosshair,
      color: '#fb7185',
    },
    {
      id: 'dashed',
      done: progress.dashed,
      label: 'Dash',
      hint: isTouch ? 'Tap the Dash button' : 'Press Space or Shift',
      icon: Wind,
      color: '#a78bfa',
    },
    {
      id: 'ability',
      done: progress.ability,
      label: 'Hero Skill',
      hint: isTouch ? 'Tap Skill button' : 'Press E',
      icon: Sparkles,
      color: '#34d399',
    },
  ];

  const activeStep = steps.find((s) => !s.done);
  if (!activeStep) return null;
  const ActiveIcon = activeStep.icon;
  const completedCount = steps.filter((s) => s.done).length;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[76px] z-20 flex justify-center px-3 sm:top-[84px]">
      <div className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl bg-slate-950/88 px-3 py-2 text-slate-100 ring-1 ring-cyan-400/45 backdrop-blur-md">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{
            backgroundColor: `${activeStep.color}22`,
            color: activeStep.color,
            boxShadow: `inset 0 0 0 1px ${activeStep.color}66`,
          }}
        >
          <ActiveIcon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-sm font-extrabold leading-none text-white">
              {activeStep.label}
            </span>
            <span className="font-mono-num text-[10px] font-bold text-slate-400">
              {completedCount + 1}/4
            </span>
          </div>
          <div className="mt-0.5 text-[11px] leading-tight text-slate-300">{activeStep.hint}</div>
          <div className="mt-1.5 flex items-center gap-1">
            {steps.map((s) => (
              <span
                key={s.id}
                className="flex h-1.5 flex-1 items-center justify-center rounded-full transition-colors"
                style={{
                  backgroundColor: s.done
                    ? '#34d399'
                    : s.id === activeStep.id
                      ? activeStep.color
                      : 'rgba(148,163,184,0.28)',
                }}
              >
                {s.done && <Check className="sr-only" />}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="flex h-7 shrink-0 items-center gap-1 rounded-lg bg-slate-800/90 px-2 text-[10px] font-bold text-slate-300 hover:bg-slate-700 hover:text-white active:scale-95"
        >
          <span>Skip</span>
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};
