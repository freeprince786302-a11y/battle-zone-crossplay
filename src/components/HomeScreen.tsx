import React, { useState } from 'react';
import { HelpCircle, LogIn, Plus, Users, X } from 'lucide-react';
import { AVATARS } from '../game/words';
import { sanitizeRoomCode } from '../game/network';

interface HomeScreenProps {
  name: string;
  avatarId: string;
  joinCode: string;
  busy: boolean;
  errorText: string | null;
  onNameChange: (val: string) => void;
  onAvatarChange: (id: string) => void;
  onJoinCodeChange: (val: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  name,
  avatarId,
  joinCode,
  busy,
  errorText,
  onNameChange,
  onAvatarChange,
  onJoinCodeChange,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [showRules, setShowRules] = useState(false);
  const canSubmit = name.trim().length > 0 && !busy;

  return (
    <div className="flex flex-1 flex-col justify-between gap-4 py-1">
      {/* Brand Hero */}
      <div className="text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] border-2 border-amber-300/60 bg-gradient-to-b from-amber-300 to-amber-500 text-5xl shadow-[0_10px_30px_rgba(251,191,36,0.28)]">
          🕵️
        </div>
        <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-amber-100">
          Jhoota Kaun?
        </h2>
        <p className="mt-1 text-sm font-medium text-purple-100/80">
          3 se 8 dost · Ek lafz · Ek pakka jhoota!
        </p>
      </div>

      {/* Player Card: Name + Avatar */}
      <div className="space-y-3 rounded-[26px] border border-white/15 bg-white/8 p-4 backdrop-blur-md">
        <div>
          <label
            htmlFor="jk-name"
            className="font-display text-xs font-bold tracking-wide text-amber-300 uppercase"
          >
            Apna Naam Likho
          </label>
          <input
            id="jk-name"
            type="text"
            maxLength={14}
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="Maslan: Bilal, Ayesha, Chotu..."
            className="mt-1.5 h-12 w-full rounded-2xl border-2 border-white/15 bg-[#160f2b]/80 px-4 font-display text-base font-semibold text-white placeholder:text-purple-200/40 focus:border-amber-300 focus:outline-none"
          />
        </div>

        <div>
          <div className="font-display text-xs font-bold tracking-wide text-amber-300 uppercase">
            Kirdar Chuno
          </div>
          <div className="mt-1.5 grid grid-cols-6 gap-1.5">
            {AVATARS.map((av) => {
              const selected = av.id === avatarId;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => onAvatarChange(av.id)}
                  aria-label={av.label}
                  aria-pressed={selected}
                  className={`flex h-11 flex-col items-center justify-center rounded-xl border-2 text-2xl transition active:scale-95 ${
                    selected
                      ? 'border-amber-300 bg-amber-400/25 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                      : 'border-white/10 bg-[#160f2b]/55 hover:bg-white/10'
                  }`}
                >
                  <span className="leading-none">{av.emoji}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Error banner */}
      {errorText && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/50 bg-rose-950/75 px-3.5 py-2.5 text-center font-display text-xs font-semibold text-rose-100"
        >
          {errorText}
        </div>
      )}

      {/* Room Create / Join Actions */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onCreateRoom}
          disabled={!canSubmit}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border border-amber-200/70 bg-amber-400 font-display text-lg font-bold text-amber-950 shadow-[0_5px_0_#b45309] transition active:translate-y-0.5 active:shadow-none disabled:opacity-50"
        >
          <Plus className="h-5 w-5" />
          <span>{busy ? 'Tayar ho raha hai...' : 'Naya Room Banao'}</span>
        </button>

        <div className="rounded-[24px] border border-white/15 bg-white/8 p-3 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              maxLength={4}
              value={joinCode}
              onChange={(e) => onJoinCodeChange(sanitizeRoomCode(e.target.value))}
              placeholder="CODE"
              aria-label="4 huroof ka room code"
              className="h-12 w-28 shrink-0 rounded-2xl border-2 border-white/15 bg-[#160f2b]/80 text-center font-display text-xl font-bold tracking-[0.2em] text-amber-200 placeholder:tracking-normal placeholder:text-purple-200/35 focus:border-emerald-300 focus:outline-none"
            />
            <button
              type="button"
              onClick={onJoinRoom}
              disabled={!canSubmit || sanitizeRoomCode(joinCode).length !== 4}
              className="flex h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-emerald-200/50 bg-emerald-400 font-display text-base font-bold text-emerald-950 shadow-[0_4px_0_#047857] transition active:translate-y-0.5 active:shadow-none disabled:opacity-45"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <span>Room Mein Jao</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowRules(true)}
          className="mx-auto flex h-10 items-center gap-1.5 rounded-xl px-3 font-display text-xs font-semibold text-purple-100/80 transition hover:text-amber-200"
        >
          <HelpCircle className="h-4 w-4" />
          <span>Kaise Khelein?</span>
          <span aria-hidden="true">·</span>
          <Users className="h-3.5 w-3.5" />
          <span>2–8 dost</span>
        </button>
      </div>

      {/* Rules Modal */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0a1f]/84 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRules(false)}
        >
          <div
            className="animate-pop w-full max-w-xs rounded-[28px] border border-white/15 bg-[#2a194d] p-5 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-amber-200">
                Kaise Khelein?
              </h3>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                aria-label="Band karo"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-sm leading-snug text-purple-50">
              <li>1. Sab doston ko ek hi <strong>chhupa lafz</strong> milta hai — sirf ek <strong>Jhoota</strong> ko nahi!</li>
              <li>2. Baari baari <strong>1 lafz ka ishara</strong> do (magar seedha lafz nahi!).</li>
              <li>3. Baat karo aur <strong>vote</strong> karke Jhoota pakro! (2 players mein vote nahi, Jhoota seedha lafz guess karta hai)</li>
              <li>4. Pakre jaane par Jhoota ko <strong>1 aakhri chance</strong> milta hai lafz guess karke baazi palatne ka!</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowRules(false)}
              className="mt-4 h-11 w-full rounded-2xl bg-amber-400 font-display text-base font-bold text-amber-950 shadow-[0_4px_0_#b45309]"
            >
              Samajh Gaya!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
