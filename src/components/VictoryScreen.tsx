import React, { useState } from 'react';
import { Award, Coins, Film, Flame, Map, Monitor, RotateCcw, Smartphone, Sparkles, Trophy } from 'lucide-react';
import { HEROES, MAPS, MATCH_MODES } from '../game/constants';
import { DeviceType, HudSnapshot } from '../game/types';

export interface MatchRewardsBanner {
  earnedXp: number;
  earnedCoins: number;
  leveledUp: boolean;
  newAchievements: string[];
  winStreak: number;
}

interface VictoryScreenProps {
  hud: HudSnapshot;
  rotated?: boolean;
  rewards?: MatchRewardsBanner | null;
  onPlayAgain: () => void;
  onWatchReplay?: () => void;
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
  rewards,
  onPlayAgain,
  onWatchReplay,
  onBackToLobby,
}) => {
  const localPlayer = hud.players.find((p) => p.id === hud.localId);
  const isVictory =
    hud.matchMode === 'tdm'
      ? hud.winnerTeam !== null && localPlayer?.team === hud.winnerTeam
      : hud.matchMode === 'zombie'
        ? hud.zombieWave >= 5
        : hud.winnerId === hud.localId;

  const winner = hud.players.find((p) => p.id === hud.winnerId);
  const canRestart = hud.role === 'host' || hud.role === 'practice';
  const mapSpec = MAPS[hud.mapId];
  const modeSpec = MATCH_MODES[hud.matchMode] ?? MATCH_MODES.ffa;

  const headline =
    hud.matchMode === 'zombie'
      ? `WAVE ${hud.zombieWave}`
      : hud.matchMode === 'tdm'
        ? isVictory
          ? 'TEAM WIN'
          : 'TEAM LOSS'
        : isVictory
          ? 'VICTORY'
          : 'DEFEAT';

  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const subline =
    hud.matchMode === 'tdm'
      ? `Cyan ${hud.teamKills[0]} - ${hud.teamKills[1]} Rose`
      : hud.matchMode === 'zombie'
        ? `${localPlayer?.kills ?? 0} zombies eliminated`
        : hud.matchMode === 'koth'
          ? `${winner ? winner.name : 'Winner'} · ${Math.floor(winner?.kothScore ?? 0)} pts`
          : hud.matchMode === 'gun_game'
            ? `${winner ? winner.name : 'Winner'} finished ladder`
            : hud.matchMode === 'last_stand'
              ? `${winner ? winner.name : 'Winner'} · Last survivor`
              : winner
                ? `${winner.name} · ${winner.kills} K`
                : 'Match finished';

  const mvp =
    hud.players.length > 0
      ? hud.players.reduce((best, p) => (p.mvpScore > best.mvpScore ? p : best), hud.players[0])
      : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/80 p-3 pt-safe pb-safe pl-safe pr-safe backdrop-blur-md">
      <div
        className={`grid w-full max-w-4xl items-center gap-3 rounded-2xl bg-slate-900/95 p-4 ring-1 ring-white/15 lg:gap-5 lg:p-5 ${
          rotated ? 'grid-cols-12' : 'grid-cols-1 md:grid-cols-12'
        }`}
      >
        {/* Left Column: Result + Rewards + Actions */}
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
                className={`font-display text-3xl font-extrabold leading-none tracking-wide lg:text-4xl ${
                  isVictory ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {headline}
              </h2>
              <p className="mt-1 truncate text-xs text-slate-300">
                {subline} · <span style={{ color: modeSpec.accent }}>{modeSpec.shortName}</span> ·{' '}
                <span style={{ color: mapSpec.accent }}>{mapSpec.name}</span>
              </p>
            </div>
          </div>

          {rewards && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-950/75 px-3 py-2 text-[11px] font-bold ring-1 ring-white/10">
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" />+{rewards.earnedXp} XP
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Coins className="h-3.5 w-3.5" />+{rewards.earnedCoins}
              </span>
              {rewards.winStreak > 1 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-0.5 text-orange-300">
                    <Flame className="h-3.5 w-3.5" />
                    {rewards.winStreak} Streak
                  </span>
                </>
              )}
              {rewards.leveledUp && (
                <span className="ml-auto rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/50">
                  LEVEL UP!
                </span>
              )}
              {rewards.newAchievements.length > 0 && (
                <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-fuchsia-300 ring-1 ring-fuchsia-400/40">
                  +{rewards.newAchievements.length} Badge
                </span>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            {canRestart ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 text-sm font-bold text-slate-950 transition-all hover:bg-cyan-300 active:scale-[0.98] lg:h-11"
              >
                <RotateCcw className="h-4 w-4" />
                Quick Rematch
              </button>
            ) : (
              <div className="flex h-10 w-full items-center justify-center rounded-xl bg-slate-800 text-xs font-medium text-cyan-200">
                Waiting for host...
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              {hud.hasReplay && onWatchReplay ? (
                <button
                  type="button"
                  onClick={onWatchReplay}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-500/30 active:scale-[0.98]"
                >
                  <Film className="h-3.5 w-3.5" />
                  Kill Cam
                </button>
              ) : null}
              <button
                type="button"
                onClick={onBackToLobby}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200 ring-1 ring-white/10 hover:bg-slate-700 active:scale-[0.98] ${
                  hud.hasReplay && onWatchReplay ? '' : 'col-span-2'
                }`}
              >
                <Map className="h-3.5 w-3.5" />
                Lobby
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Match Awards + Standings Table */}
        <div
          className={`flex flex-col gap-2 ${rotated ? 'col-span-7' : 'md:col-span-7'}`}
        >
          {hud.matchAwards.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {hud.matchAwards.slice(0, 4).map((award) => (
                <div
                  key={award.label}
                  className="flex flex-col rounded-xl bg-slate-950/80 px-2.5 py-1.5 ring-1 ring-white/10"
                  style={{ boxShadow: `0 0 0 1px ${award.color}55` }}
                >
                  <span
                    className="flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider"
                    style={{ color: award.color }}
                  >
                    <Award className="h-3 w-3 shrink-0" />
                    {award.label}
                  </span>
                  <span className="truncate text-xs font-bold text-white">{award.playerName}</span>
                  <span className="font-mono-num truncate text-[10px] text-slate-400">
                    {award.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-hidden rounded-xl bg-slate-950/75 ring-1 ring-white/10">
            <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-2 border-b border-white/10 px-3 py-1.5 text-[10px] font-medium text-slate-400 lg:gap-3 lg:px-3.5">
              <span>Player</span>
              <span className="w-7 text-right">
                {hud.matchMode === 'koth' ? 'PT' : 'K'}
              </span>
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
                  className={`grid grid-cols-[1fr_auto_auto_auto_auto] items-center gap-2 px-3 py-1.5 text-xs lg:gap-3 lg:px-3.5 lg:py-2 lg:text-sm ${
                    idx > 0 ? 'border-t border-white/5' : ''
                  } ${isLocal ? 'bg-cyan-500/10' : ''}`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="font-mono-num w-3 text-[11px] font-bold text-slate-500">
                      {idx + 1}
                    </span>
                    <div
                      className="h-6 w-6 shrink-0 overflow-hidden rounded-md bg-slate-800 lg:h-7 lg:w-7"
                      style={{
                        boxShadow: `0 0 0 1.5px ${
                          hud.matchMode === 'tdm'
                            ? p.team === 0
                              ? '#22d3ee'
                              : '#fb7185'
                            : hero.color
                        }`,
                      }}
                    >
                      {!imgErrors[hero.id] ? (
                        <img
                          src={hero.avatar}
                          alt={hero.name}
                          referrerPolicy="no-referrer"
                          onError={() => setImgErrors((prev) => ({ ...prev, [hero.id]: true }))}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-full w-full items-center justify-center text-[10px] font-bold text-white"
                          style={{ backgroundColor: hero.darkTint }}
                        >
                          {hero.name[0]}
                        </div>
                      )}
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
                    {hud.matchMode === 'koth' ? Math.floor(p.kothScore) : p.kills}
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
    </div>
  );
};
