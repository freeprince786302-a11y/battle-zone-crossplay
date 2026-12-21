import React from 'react';
import { Award, Map, Monitor, RotateCcw, Smartphone, Trophy } from 'lucide-react';
import { HEROES, MAPS } from '../game/constants';
import { DeviceType, HudSnapshot } from '../game/types';

interface VictoryScreenProps {
  hud: HudSnapshot;
  rotated?: boolean;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

function renderSmallBadge(deviceType?: DeviceType, isBot?: boolean) {
  if (isBot) {
    return (
      <span className="font-mono-num shrink-0 rounded bg-slate-700/70 px-1 py-0.5 text-[8px] font-bold leading-none text-slate-300">
        BOT
      </span>
    );
  }
  const isMob = deviceType === 'mob';
  return (
    <span
      className={`font-mono-num inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[8px] font-bold leading-none ${
        isMob
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35'
          : 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35'
      }`}
    >
      {isMob ? <Smartphone className="h-2.5 w-2.5" /> : <Monitor className="h-2.5 w-2.5" />}
      {isMob ? 'MOB' : 'PC'}
    </span>
  );
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  hud,
  rotated = false,
  onPlayAgain,
  onBackToLobby,
}) => {
  const isVictory = hud.winnerId === hud.localId;
  const winner = hud.players.find((p) => p.id === hud.winnerId);
  const canRestart = hud.role === 'host' || hud.role === 'practice';
  const mapSpec = MAPS[hud.mapId];

  const mvp =
    hud.players.length > 0
      ? hud.players.reduce((best, p) => (p.mvpScore > best.mvpScore ? p : best), hud.players[0])
      : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/80 p-3 pt-safe pb-safe pl-safe pr-safe backdrop-blur-md">
      <div
        className={`grid w-full max-w-3xl items-center gap-3 rounded-2xl bg-slate-900/95 p-4 ring-1 ring-white/15 lg:gap-5 lg:p-6 ${
          rotated ? 'grid-cols-12' : 'grid-cols-1 md:grid-cols-12'
        }`}
      >
        {/* Left Column: Result + MVP + Actions */}
        <div
          className={`flex flex-col justify-between gap-2.5 ${
            rotated ? 'col-span-5' : 'md:col-span-5'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl lg:h-14 lg:w-14 ${
                isVictory
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
              }`}
            >
              <Trophy className="h-6 w-6 lg:h-7 lg:w-7" />
            </div>
            <div className="min-w-0">
              <h2
                className={`font-display text-4xl font-extrabold leading-none tracking-wide lg:text-5xl ${
                  isVictory ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {isVictory ? 'VICTORY' : 'DEFEAT'}
              </h2>
              <p className="mt-1 truncate text-xs text-slate-300">
                {winner ? `${winner.name} · ${winner.kills} K` : 'Match finished'}
                {' · '}
                <span style={{ color: mapSpec.accent }}>{mapSpec.name}</span>
              </p>
            </div>
          </div>

          {mvp && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-3 py-2 ring-1 ring-amber-400/35">
              <div className="flex min-w-0 items-center gap-2">
                <Award className="h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                    Match MVP
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-white lg:text-sm">
                      {mvp.name}
                    </span>
                    {renderSmallBadge(mvp.deviceType, mvp.isBot)}
                  </div>
                </div>
              </div>
              <div className="font-mono-num shrink-0 text-right text-[10px] text-amber-200 lg:text-xs">
                <div className="font-bold">
                  {mvp.kills}K · {mvp.accuracy}%
                </div>
                <div className="text-[9px] text-amber-300/80">LVL {mvp.level}</div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {canRestart ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 text-sm font-bold text-slate-950 transition-all hover:bg-cyan-300 active:scale-[0.98] lg:h-12 lg:text-base"
              >
                <RotateCcw className="h-4 w-4" />
                Rematch
              </button>
            ) : (
              <div className="flex h-10 w-full items-center justify-center rounded-xl bg-slate-800 text-xs font-medium text-cyan-200 lg:h-12">
                Waiting for host...
              </div>
            )}
            <button
              type="button"
              onClick={onBackToLobby}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200 ring-1 ring-white/10 hover:bg-slate-700 active:scale-[0.98] lg:h-11 lg:text-sm"
            >
              <Map className="h-4 w-4" />
              Change Map / Lobby
            </button>
          </div>
        </div>

        {/* Right Column: Standings Table with PC/MOB/BOT Badges */}
        <div
          className={`overflow-hidden rounded-xl bg-slate-950/75 ring-1 ring-white/10 ${
            rotated ? 'col-span-7' : 'md:col-span-7'
          }`}
        >
          <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-2 border-b border-white/10 px-3 py-1.5 text-[10px] font-medium text-slate-400 lg:gap-3 lg:px-3.5 lg:py-2 lg:text-[11px]">
            <span>Player</span>
            <span className="w-7 text-right">K</span>
            <span className="w-7 text-right">D</span>
            <span className="w-10 text-right">Acc</span>
            <span className="w-7 text-right">Lvl</span>
          </div>
          {hud.players.map((p, idx) => {
            const hero = HEROES[p.heroId];
            const isLocal = p.id === hud.localId;
            const isMvp = mvp?.id === p.id;
            return (
              <div
                key={p.id}
                className={`grid grid-cols-[1fr_auto_auto_auto_auto] items-center gap-2 px-3 py-2 text-xs lg:gap-3 lg:px-3.5 lg:py-2.5 lg:text-sm ${
                  idx > 0 ? 'border-t border-white/5' : ''
                } ${isLocal ? 'bg-cyan-500/10' : ''}`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="font-mono-num w-3 text-[11px] font-bold text-slate-500">
                    {idx + 1}
                  </span>
                  <div
                    className="h-6 w-6 shrink-0 overflow-hidden rounded-md bg-slate-800 lg:h-7 lg:w-7"
                    style={{ boxShadow: `0 0 0 1.5px ${hero.color}` }}
                  >
                    <img
                      src={hero.avatar}
                      alt={hero.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="truncate font-semibold text-white">{p.name}</span>
                  {renderSmallBadge(p.deviceType, p.isBot)}
                  {isMvp && (
                    <span className="shrink-0 rounded bg-amber-400/20 px-1 py-0.5 text-[8px] font-extrabold text-amber-300 ring-1 ring-amber-400/40">
                      MVP
                    </span>
                  )}
                </div>
                <span className="font-mono-num w-7 text-right font-bold text-cyan-300">
                  {p.kills}
                </span>
                <span className="font-mono-num w-7 text-right text-slate-400">{p.deaths}</span>
                <span className="font-mono-num w-10 text-right text-[11px] text-slate-200">
                  {p.accuracy}%
                </span>
                <span className="font-mono-num w-7 text-right text-[11px] font-semibold text-amber-300">
                  L{p.level}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
