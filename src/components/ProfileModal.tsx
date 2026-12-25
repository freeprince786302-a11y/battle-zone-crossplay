import React, { useEffect, useState } from 'react';
import { Award, Check, Coins, Flame, Lock, Palette, ShoppingBag, Target, Trophy, X } from 'lucide-react';
import { HEROES } from '../game/constants';
import {
  ACHIEVEMENTS,
  BULLET_TRAILS,
  HERO_SKINS,
  KILL_EFFECTS,
  ProgressionData,
  getAccountXpForLevel,
  getFavoriteHero,
  getRankTitle,
} from '../game/progression';

interface ProfileModalProps {
  progression: ProgressionData;
  onClose: () => void;
  onClaimQuest: (questId: string) => void;
  onCosmeticAction: (kind: 'skin' | 'trail' | 'killEffect', id: string) => void;
}

type ProfileTab = 'stats' | 'shop' | 'quests' | 'badges';

export const ProfileModal: React.FC<ProfileModalProps> = ({
  progression,
  onClose,
  onClaimQuest,
  onCosmeticAction,
}) => {
  const [tab, setTab] = useState<ProfileTab>('stats');
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const xpNeeded = getAccountXpForLevel(progression.level);
  const xpPct = xpNeeded > 0 ? Math.max(0, Math.min(100, (progression.xp / xpNeeded) * 100)) : 0;
  const kd =
    progression.totalDeaths > 0
      ? (progression.totalKills / progression.totalDeaths).toFixed(2)
      : progression.totalKills.toFixed(1);
  const favHero = HEROES[getFavoriteHero(progression)] ?? HEROES.commando;
  const claimableCount = progression.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 pt-safe pb-safe pl-safe pr-safe backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90%] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-slate-900/95 text-slate-100 ring-1 ring-white/15"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 font-mono-num text-sm font-extrabold text-cyan-300 ring-1 ring-cyan-400/50">
              L{progression.level}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-lg font-extrabold leading-none tracking-wide text-white">
                  {getRankTitle(progression.level)}
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                  <Coins className="h-3 w-3" />
                  {progression.coins}
                </span>
                {progression.loginStreak && progression.loginStreak > 0 ? (
                  <span className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-orange-300 ring-1 ring-orange-400/40">
                    <Flame className="h-2.5 w-2.5" />
                    {progression.loginStreak}d
                  </span>
                ) : null}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-800 sm:w-40">
                  <div className="h-full bg-cyan-400 transition-all" style={{ width: `${xpPct}%` }} />
                </div>
                <span className="font-mono-num text-[10px] text-slate-400">
                  {progression.xp}/{xpNeeded} XP
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-white/10 bg-slate-950/50 p-1.5">
          {[
            { id: 'stats' as const, label: 'Stats', icon: Trophy },
            { id: 'shop' as const, label: 'Loadout', icon: ShoppingBag },
            { id: 'quests' as const, label: 'Quests', icon: Target, badge: claimableCount },
            { id: 'badges' as const, label: 'Badges', icon: Award },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                  active
                    ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-400/50'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[9px] font-extrabold text-slate-950">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
          {tab === 'stats' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Wins', value: `${progression.totalWins}/${progression.totalMatches}`, color: '#34d399' },
                  { label: 'K/D Ratio', value: kd, color: '#22d3ee' },
                  { label: 'Total Kills', value: String(progression.totalKills), color: '#facc15' },
                  { label: 'Total DMG', value: progression.totalDamage.toLocaleString(), color: '#fb7185' },
                  { label: 'Win Streak', value: String(progression.winStreak), color: '#e879f9' },
                  { label: 'Best Win Strk', value: String(progression.bestWinStreak), color: '#c084fc' },
                  { label: 'Best Kill Strk', value: String(progression.bestKillStreak), color: '#fb923c' },
                  { label: 'Zombie Best', value: `W${progression.bestZombieWave}`, color: '#a3e635' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-slate-950/75 px-3 py-2 ring-1 ring-white/10"
                  >
                    <div className="text-[10px] font-medium text-slate-400">{stat.label}</div>
                    <div
                      className="font-mono-num mt-0.5 text-lg font-extrabold leading-tight"
                      style={{ color: stat.color }}
                    >
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 rounded-xl bg-slate-950/75 p-3 ring-1 ring-white/10">
                <div
                  className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-800"
                  style={{ boxShadow: `0 0 0 2px ${favHero.color}` }}
                >
                  {!avatarFailed ? (
                    <img
                      src={favHero.avatar}
                      alt={favHero.name}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center text-base font-bold text-white"
                      style={{ backgroundColor: favHero.darkTint }}
                    >
                      {favHero.name[0]}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Favorite Hero
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-extrabold text-white">{favHero.name}</span>
                    <span className="text-xs font-semibold" style={{ color: favHero.color }}>
                      {favHero.traitLabel}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 ring-1 ring-amber-400/30">
                  <Flame className="h-3.5 w-3.5" />
                  {progression.winStreak > 0 ? `${progression.winStreak} Streak` : 'Ready'}
                </div>
              </div>
            </div>
          )}

          {tab === 'shop' && (
            <div className="flex flex-col gap-3.5">
              {[
                {
                  title: 'Hero Skins',
                  kind: 'skin' as const,
                  items: HERO_SKINS,
                  unlocked: progression.unlockedSkins as string[],
                  selected: progression.selectedSkin as string,
                },
                {
                  title: 'Bullet Trails',
                  kind: 'trail' as const,
                  items: BULLET_TRAILS,
                  unlocked: progression.unlockedTrails as string[],
                  selected: progression.selectedTrail as string,
                },
                {
                  title: 'Kill Effects',
                  kind: 'killEffect' as const,
                  items: KILL_EFFECTS,
                  unlocked: progression.unlockedKillEffects as string[],
                  selected: progression.selectedKillEffect as string,
                },
              ].map((group) => (
                <div key={group.kind}>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Palette className="h-3.5 w-3.5 text-cyan-300" />
                    {group.title}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {group.items.map((item) => {
                      const owned = group.unlocked.includes(item.id);
                      const equipped = group.selected === item.id;
                      const canBuy = progression.coins >= item.cost;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!owned && !canBuy}
                          onClick={() => onCosmeticAction(group.kind, item.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl p-2.5 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                            equipped
                              ? 'bg-cyan-500/15 ring-2 ring-cyan-400'
                              : 'bg-slate-950/75 ring-1 ring-white/10 hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-6 w-6 shrink-0 rounded-full ring-1 ring-white/25"
                              style={{
                                background: item.secondary
                                  ? `linear-gradient(135deg, ${item.color}, ${item.secondary})`
                                  : item.color,
                              }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white">{item.name}</div>
                              <div className="font-mono-num text-[10px] text-slate-400">
                                {equipped ? 'Equipped' : owned ? 'Owned' : `${item.cost} coins`}
                              </div>
                            </div>
                          </div>
                          {equipped ? (
                            <Check className="h-4 w-4 shrink-0 text-cyan-300" />
                          ) : !owned ? (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'quests' && (
            <div className="flex flex-col gap-2">
              {progression.dailyQuests.map((q) => {
                const done = q.progress >= q.target;
                const pct = q.target > 0 ? Math.max(0, Math.min(100, (q.progress / q.target) * 100)) : 0;
                return (
                  <div
                    key={q.id}
                    className={`flex items-center justify-between gap-3 rounded-xl bg-slate-950/75 p-3 ring-1 ${
                      done && !q.claimed ? 'ring-amber-400/60' : 'ring-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-white">{q.label}</span>
                        <span className="font-mono-num shrink-0 text-[11px] font-semibold text-slate-300">
                          {q.progress}/{q.target}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full transition-all ${done ? 'bg-emerald-400' : 'bg-cyan-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    {q.claimed ? (
                      <span className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[10px] font-bold text-slate-400">
                        Claimed
                      </span>
                    ) : done ? (
                      <button
                        type="button"
                        onClick={() => onClaimQuest(q.id)}
                        className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300 active:scale-95"
                      >
                        +{q.reward}
                      </button>
                    ) : (
                      <span className="font-mono-num shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[10px] font-bold text-amber-300 ring-1 ring-white/10">
                        {q.reward}c
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'badges' && (
            <div className="grid grid-cols-2 gap-2">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = progression.achievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`flex items-center gap-2.5 rounded-xl p-2.5 ring-1 ${
                      unlocked ? 'bg-slate-950/90 ring-white/20' : 'bg-slate-950/45 opacity-60 ring-white/10'
                    }`}
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: unlocked ? `${ach.color}28` : 'rgba(30,41,59,0.7)',
                        color: unlocked ? ach.color : '#64748b',
                      }}
                    >
                      <Award className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-white">{ach.name}</div>
                      <div className="truncate text-[10px] text-slate-400">{ach.desc}</div>
                    </div>
                    <span className="font-mono-num shrink-0 text-[10px] font-bold text-amber-300">
                      {unlocked ? '✓' : `+${ach.reward}`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
