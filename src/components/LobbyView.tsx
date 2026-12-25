import React from 'react';
import { Copy, Crown, Play, Share2, Wifi, WifiOff } from 'lucide-react';
import { CATEGORIES, type CategorySelection } from '../game/words';
import type { PublicGameState } from '../game/types';

interface LobbyViewProps {
  state: PublicGameState;
  isHost: boolean;
  myId: string;
  onCopyCode: () => void;
  onShareInvite: () => void;
  onSettingsChange: (category: CategorySelection, rounds: number) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  state,
  isHost,
  myId,
  onCopyCode,
  onShareInvite,
  onSettingsChange,
  onStartGame,
  onLeave,
}) => {
  const connectedCount = state.players.filter((p) => p.connected).length;
  const canStart = connectedCount >= 3;

  return (
    <div className="flex flex-1 flex-col justify-between gap-3 py-1">
      {/* Big Shareable 4-Letter Room Code */}
      <div className="rounded-[26px] border-2 border-amber-300/45 bg-gradient-to-b from-amber-400/20 to-white/5 p-4 text-center backdrop-blur-md">
        <div className="font-display text-xs font-bold tracking-wider text-amber-300 uppercase">
          Room Code (Doston ko bhejo)
        </div>
        <div className="mt-1 font-display text-5xl font-bold tracking-[0.18em] text-white tabular-nums">
          {state.roomCode}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCopyCode}
            className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/20 bg-white/10 font-display text-sm font-bold text-amber-100 active:scale-95"
          >
            <Copy className="h-4 w-4 shrink-0" />
            <span>Code Copy</span>
          </button>
          <button
            type="button"
            onClick={onShareInvite}
            className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-emerald-400 font-display text-sm font-bold text-emerald-950 shadow-[0_4px_0_#047857] active:translate-y-0.5 active:shadow-none"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>Invite Bhejo</span>
          </button>
        </div>
      </div>

      {/* Player Roster (3-8) */}
      <div className="rounded-[26px] border border-white/15 bg-white/8 p-3.5 backdrop-blur-md">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-display text-sm font-bold text-amber-200">
            Dost ({connectedCount}/8)
          </h3>
          <span className="text-[11px] font-semibold text-purple-200/80">
            {canStart ? 'Sab ready!' : `Aur ${3 - connectedCount} dost chahiye`}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {state.players.map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-2 rounded-2xl border px-2.5 py-2 ${
                p.id === myId
                  ? 'border-amber-300/60 bg-amber-400/15'
                  : 'border-white/10 bg-[#160f2b]/55'
              } ${!p.connected ? 'opacity-50' : ''}`}
            >
              <span className="text-2xl leading-none">{p.avatarEmoji}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="truncate font-display text-sm font-bold text-white">
                    {p.name}
                  </span>
                  {p.isHost && (
                    <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-label="Host" />
                  )}
                </div>
                <div className="flex items-center gap-1 text-[10px] font-semibold text-purple-200/75">
                  {p.connected ? (
                    <>
                      <Wifi className="h-2.5 w-2.5 text-emerald-400" />
                      <span>Online</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-2.5 w-2.5 text-rose-400" />
                      <span>Net gaya</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Host Game Settings */}
      {isHost ? (
        <div className="space-y-3 rounded-[26px] border border-white/15 bg-white/8 p-3.5 backdrop-blur-md">
          <div>
            <div className="font-display text-xs font-bold tracking-wide text-amber-300 uppercase">
              Category Chuno
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onSettingsChange('mix', state.totalRounds)}
                className={`h-10 rounded-xl font-display text-xs font-bold transition ${
                  state.selectedCategory === 'mix'
                    ? 'bg-amber-400 text-amber-950 shadow-[0_3px_0_#b45309]'
                    : 'bg-[#160f2b]/60 text-purple-100 hover:bg-white/10'
                }`}
              >
                🎲 Sab Mix
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSettingsChange(c.id, state.totalRounds)}
                  className={`h-10 rounded-xl font-display text-xs font-bold transition ${
                    state.selectedCategory === c.id
                      ? 'bg-amber-400 text-amber-950 shadow-[0_3px_0_#b45309]'
                      : 'bg-[#160f2b]/60 text-purple-100 hover:bg-white/10'
                  }`}
                >
                  {c.emoji} {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold tracking-wide text-amber-300 uppercase">
              Total Rounds
            </span>
            <div className="flex gap-1.5">
              {[3, 5, 7].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onSettingsChange(state.selectedCategory, r)}
                  className={`h-9 w-12 rounded-xl font-display text-sm font-bold tabular-nums transition ${
                    state.totalRounds === r
                      ? 'bg-amber-400 text-amber-950 shadow-[0_3px_0_#b45309]'
                      : 'bg-[#160f2b]/60 text-purple-100'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-center font-display text-sm font-semibold text-purple-100/90">
          Host game shuru karne wala hai... intezaar karo!
        </div>
      )}

      {/* Start / Leave */}
      <div className="space-y-2">
        {isHost && (
          <button
            type="button"
            onClick={onStartGame}
            disabled={!canStart}
            className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border border-amber-200/70 bg-amber-400 font-display text-lg font-bold text-amber-950 shadow-[0_5px_0_#b45309] transition active:translate-y-0.5 active:shadow-none disabled:opacity-45"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>{canStart ? 'Khel Shuru Karo!' : `Kam az kam 3 dost chahiye`}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="h-10 w-full rounded-2xl font-display text-xs font-bold text-purple-200/75 hover:text-white"
        >
          Room Chhoro
        </button>
      </div>
    </div>
  );
};
