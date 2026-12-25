import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bomb,
  Crosshair,
  EyeOff,
  Feather,
  Flame,
  Gamepad2,
  HeartPulse,
  LogOut,
  Maximize,
  Package,
  RefreshCw,
  Settings,
  Shuffle,
  Skull,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  EMOTE_MAP,
  EMOTE_ORDER,
  GUN_GAME_LADDER,
  HEROES,
  KOTH_WIN_SCORE,
  MAPS,
  MATCH_MODES,
  MUTATORS,
  PERKS,
  TDM_WIN_KILLS,
  WEAPONS,
  WIN_KILLS,
} from '../game/constants';
import { DeviceType, EmoteType, GraphicsQuality, HudSnapshot, PerkId } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchHud: boolean;
  graphicsQuality: GraphicsQuality;
  rotated?: boolean;
  connectionStatus?: string;
  connectionError?: string | null;
  onCycleQuality: () => void;
  onToggleTouchHud: () => void;
  onToggleMute: () => void;
  onOpenSettings?: () => void;
  onLeave: () => void;
  onSelectPerk: (perk: PerkId) => void;
  onEmote: (emote: EmoteType) => void;
  onStopReplay?: () => void;
}

const PERK_KEYS = ['Z', 'X', 'C'];

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function renderTinyDeviceTag(deviceType?: DeviceType, isBot?: boolean) {
  if (isBot) {
    return (
      <span className="font-mono-num shrink-0 rounded bg-slate-700/75 px-1 text-[8px] font-bold leading-tight text-slate-300">
        BOT
      </span>
    );
  }
  const isMob = deviceType === 'mob';
  return (
    <span
      className={`font-mono-num shrink-0 rounded px-1 text-[8px] font-bold leading-tight ${
        isMob
          ? 'bg-emerald-500/25 text-emerald-300'
          : 'bg-sky-500/25 text-sky-300'
      }`}
    >
      {isMob ? 'MOB' : 'PC'}
    </span>
  );
}

const GameHudInner: React.FC<GameHudProps> = ({
  hud,
  muted,
  showTouchHud,
  graphicsQuality,
  rotated = false,
  connectionStatus,
  connectionError,
  onCycleQuality,
  onToggleTouchHud,
  onToggleMute,
  onOpenSettings,
  onLeave,
  onSelectPerk,
  onEmote,
  onStopReplay,
}) => {
  const [emoteOpen, setEmoteOpen] = useState(false);

  useEffect(() => {
    if (!emoteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmoteOpen(false);
    };
    const onOutside = (e: PointerEvent) => {
      if (!(e.target as HTMLElement | null)?.closest('[data-emote-ui="true"]')) {
        setEmoteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onOutside);
    };
  }, [emoteOpen]);

  const showNetWarning =
    hud.role !== 'practice' &&
    (Boolean(connectionError) ||
      (connectionStatus !== undefined &&
        (connectionStatus.includes('stalled') || connectionStatus.includes('Reconnecting'))));

  const hpPct =
    hud.localMaxHp > 0 ? Math.max(0, Math.min(100, (hud.localHp / hud.localMaxHp) * 100)) : 0;
  const shPct =
    hud.localMaxShield > 0
      ? Math.max(0, Math.min(100, (hud.localShield / hud.localMaxShield) * 100))
      : 0;
  const xpPct =
    hud.localNextLevelXp > 0
      ? Math.max(0, Math.min(100, (hud.localXp / hud.localNextLevelXp) * 100))
      : 0;
  const lowHp = hud.localAlive && hpPct > 0 && hpPct <= 25;

  const wSpec = WEAPONS[hud.localWeapon];
  const heroSpec = HEROES[hud.localHeroId] ?? HEROES.commando;
  const magPct = hud.localMagMax > 0 ? Math.max(0, Math.min(100, (hud.localMag / hud.localMagMax) * 100)) : 0;
  const dashReady = hud.localDashCooldown <= 0.05;
  const abilityReady = hud.localAbilityCooldown <= 0.05;
  const ultReady = hud.localUltCharge >= 100;
  const grenadeReady = hud.localGrenadeCooldown <= 0.05;

  const chaos = hud.activeChaos;
  const chaosMeta =
    chaos?.type === 'OVERDRIVE'
      ? { label: 'OVERDRIVE', color: '#facc15', icon: <Zap className="h-3 w-3 shrink-0" /> }
      : chaos?.type === 'METEOR_STRIKE'
        ? { label: 'METEOR', color: '#fb923c', icon: <Flame className="h-3 w-3 shrink-0" /> }
        : chaos?.type === 'SUPPLY_DROP'
          ? {
              label: 'SUPPLY DROP',
              color: '#34d399',
              icon: <Package className="h-3 w-3 shrink-0" />,
            }
          : chaos?.type === 'LOW_GRAVITY'
            ? { label: 'LOW GRAV', color: '#38bdf8', icon: <Feather className="h-3 w-3 shrink-0" /> }
            : chaos?.type === 'MIRROR_CONTROLS'
              ? { label: 'MIRROR', color: '#e879f9', icon: <Shuffle className="h-3 w-3 shrink-0" /> }
              : chaos?.type === 'GIANT_BULLETS'
                ? { label: 'GIANT', color: '#fb7185', icon: <Maximize className="h-3 w-3 shrink-0" /> }
                : chaos?.type === 'INVISIBLE'
                  ? { label: 'CLOAK', color: '#94a3b8', icon: <EyeOff className="h-3 w-3 shrink-0" /> }
                  : chaos?.type === 'BOMB_RAIN'
                    ? { label: 'BOMB RAIN', color: '#f97316', icon: <Bomb className="h-3 w-3 shrink-0" /> }
                    : chaos?.type === 'REGEN_ZONE'
                      ? { label: 'HEAL ZONE', color: '#4ade80', icon: <HeartPulse className="h-3 w-3 shrink-0" /> }
                      : null;

  const aliveCount = hud.players.filter((p) => p.alive && !p.eliminatedPermanent).length;
  const modeSpec = MATCH_MODES[hud.matchMode] ?? MATCH_MODES.ffa;
  const mutatorSpec = MUTATORS[hud.mutator];

  const formatKillVerb = (weapon: HudSnapshot['killFeed'][number]['weapon']) => {
    if (weapon === 'zone') return 'zone';
    if (weapon === 'lava') return 'lava';
    if (weapon === 'meteor') return 'meteor';
    if (weapon === 'grenade') return 'boom';
    return 'KO';
  };

  const handlePickEmote = (id: EmoteType) => {
    onEmote(id);
    setEmoteOpen(false);
  };

  return (
    <>
      {lowHp && (
        <div
          className="animate-low-hp pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: 'inset 0 0 84px 16px rgba(244, 63, 94, 0.55)',
          }}
        />
      )}

      {/* Top Responsive Bar: clears Top-Left canvas radar, centers Scoreboard/Timer with PC/MOB badges, places HP/XP/Emote/Touch-Toggle Top-Right */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-1.5 pt-safe pl-safe pr-safe sm:gap-2">
        {/* Left spacer matching the top-left circular canvas radar width */}
        <div
          className={`shrink-0 lg:w-[132px] ${rotated ? 'w-[96px]' : 'w-[82px] sm:w-[96px]'}`}
          aria-hidden="true"
        />

        {/* Top-Center: Compact Scoreboard & Match/Event Timer */}
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 sm:px-1">
          <div
            className={`no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-slate-950/76 p-1 ring-1 ring-white/10 backdrop-blur-md ${
              rotated ? 'justify-center' : 'justify-start sm:justify-center'
            }`}
          >
            {hud.players.slice(0, 4).map((p) => {
              const isLocal = p.id === hud.localId;
              const pHp = p.maxHp > 0 ? Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) : 0;
              const teamBorder =
                hud.matchMode === 'tdm'
                  ? p.team === 0
                    ? 'ring-1 ring-cyan-400/70'
                    : 'ring-1 ring-rose-400/70'
                  : isLocal
                    ? 'ring-1 ring-cyan-400/55'
                    : '';
              const metric =
                hud.matchMode === 'koth'
                  ? `${Math.floor(p.kothScore)}`
                  : hud.matchMode === 'gun_game'
                    ? `T${Math.min(GUN_GAME_LADDER.length, p.gunGameTier + 1)}`
                    : `${p.kills}`;
              return (
                <div
                  key={p.id}
                  className={`flex min-w-[66px] max-w-[132px] shrink-0 flex-col rounded-lg px-2 py-0.5 ${
                    isLocal ? 'bg-slate-800/90' : 'bg-slate-900/55'
                  } ${teamBorder} ${p.eliminatedPermanent ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <span
                        className="truncate text-[10px] font-semibold leading-tight"
                        style={{ color: isLocal ? '#ffffff' : p.color }}
                      >
                        {p.name}
                      </span>
                      <span className={rotated ? 'inline-flex' : 'hidden sm:inline-flex'}>
                        {renderTinyDeviceTag(p.deviceType, p.isBot)}
                      </span>
                    </div>
                    <span className="font-mono-num shrink-0 text-[11px] font-bold leading-none text-white">
                      {metric}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${p.alive ? pHp : 0}%`,
                        backgroundColor:
                          hud.matchMode === 'tdm'
                            ? p.team === 0
                              ? '#22d3ee'
                              : '#fb7185'
                            : p.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Match Mode Status + Timer + Mutator + Chaos Event Chip */}
          <div className="flex flex-wrap items-center justify-center gap-1">
            {hud.matchMode === 'tdm' && (
              <div className="flex items-center gap-1.5 rounded-md bg-slate-950/86 px-2 py-0.5 text-[10px] font-extrabold ring-1 ring-white/10 backdrop-blur-sm">
                <span className="font-mono-num text-cyan-300">CYAN {hud.teamKills[0]}</span>
                <span className="text-slate-600">VS</span>
                <span className="font-mono-num text-rose-400">{hud.teamKills[1]} ROSE</span>
                <span className="hidden text-slate-500 sm:inline">/{TDM_WIN_KILLS}</span>
              </div>
            )}

            {hud.matchMode === 'zombie' && (
              <div className="flex items-center gap-1.5 rounded-md bg-slate-950/88 px-2 py-0.5 text-[10px] font-bold text-lime-300 ring-1 ring-lime-400/40 backdrop-blur-sm">
                <Skull className="h-3 w-3 shrink-0" />
                <span>W{hud.zombieWave}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono-num text-white">{hud.zombiesRemaining} left</span>
              </div>
            )}

            {hud.matchMode === 'last_stand' && (
              <div className="flex items-center gap-1 rounded-md bg-slate-950/88 px-2 py-0.5 text-[10px] font-bold text-rose-300 ring-1 ring-rose-400/40 backdrop-blur-sm">
                <Crosshair className="h-3 w-3 shrink-0" />
                <span className="font-mono-num">{aliveCount} ALIVE</span>
              </div>
            )}

            {hud.matchMode === 'koth' && (
              <div className="flex items-center gap-1 rounded-md bg-slate-950/88 px-2 py-0.5 text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm">
                <span>
                  {hud.kothContested
                    ? 'CONTESTED'
                    : hud.kothOwnerTeam === null
                      ? 'HILL OPEN'
                      : 'HILL HELD'}
                </span>
                <span className="font-mono-num text-white">/{KOTH_WIN_SCORE}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-md bg-slate-950/78 px-2 py-0.5 text-[10px] font-semibold text-slate-300 ring-1 ring-white/10 backdrop-blur-sm">
              <span className="font-mono-num font-bold text-white">
                {formatClock(hud.matchTime)}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-cyan-300">Z{hud.zoneStage}</span>
              <span className="hidden text-slate-600 sm:inline">·</span>
              <span className="hidden font-bold sm:inline" style={{ color: modeSpec.accent }}>
                {hud.matchMode === 'ffa' ? `FT${WIN_KILLS}` : modeSpec.shortName}
              </span>
              <span className="hidden text-slate-600 md:inline">·</span>
              <span className="hidden truncate md:inline" style={{ color: MAPS[hud.mapId].accent }}>
                {hud.roomCode || MAPS[hud.mapId].name}
              </span>
            </div>

            {hud.mutator !== 'none' && mutatorSpec && (
              <div
                className="flex items-center gap-1 rounded-md bg-slate-950/88 px-2 py-0.5 text-[10px] font-bold tracking-wide backdrop-blur-sm"
                style={{
                  color: mutatorSpec.accent,
                  boxShadow: `0 0 0 1px ${mutatorSpec.accent}77`,
                }}
              >
                <span>{mutatorSpec.name.toUpperCase()}</span>
              </div>
            )}

            {hud.localComebackActive && (
              <div className="flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-200 ring-1 ring-amber-400/60 backdrop-blur-sm">
                <Flame className="h-3 w-3 shrink-0 text-amber-300" />
                SURGE +25%
              </div>
            )}

            {chaos && chaosMeta && (
              <div
                className="flex items-center gap-1 rounded-md bg-slate-950/88 px-2 py-0.5 text-[10px] font-bold tracking-wide backdrop-blur-sm"
                style={{
                  color: chaosMeta.color,
                  boxShadow: `0 0 0 1px ${chaosMeta.color}88`,
                }}
              >
                {chaosMeta.icon}
                <span>{chaosMeta.label}</span>
                {chaos.timer > 0 && (
                  <span className="font-mono-num text-white">{Math.ceil(chaos.timer)}s</span>
                )}
              </div>
            )}

            {hud.localOutsideZone && hud.localAlive && (
              <div className="flex items-center gap-1 rounded-md bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white ring-1 ring-rose-300/60">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                ZONE
              </div>
            )}
          </div>

          {hud.bossHp !== undefined && hud.bossMaxHp !== undefined && hud.bossHp > 0 && (
            <div className="flex w-full max-w-[260px] flex-col gap-0.5 rounded-lg bg-slate-950/90 px-2.5 py-1 ring-1 ring-rose-500/60 backdrop-blur-md">
              <div className="flex items-center justify-between text-[10px] font-extrabold leading-none">
                <span className="flex items-center gap-1 tracking-wide text-rose-300">
                  <Skull className="h-3 w-3 text-rose-400" />
                  {hud.bossName || 'BOSS'}
                </span>
                <span className="font-mono-num text-white">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Health/Shield/XP Card, Emote, Touch HUD Toggle, Mute, Leave */}
        <div
          className="pointer-events-auto relative flex shrink-0 flex-col items-end gap-1"
          data-ui-control="true"
        >
          <div className="flex items-center gap-1 sm:gap-1.5">
            {/* Compact HP / Shield / XP Card */}
            <div
              className={`w-[124px] flex-col gap-0.5 rounded-lg bg-slate-950/78 px-2 py-1 ring-1 ring-white/10 backdrop-blur-md lg:w-[152px] ${
                rotated ? 'flex' : 'hidden sm:flex'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-semibold leading-none">
                <span className={lowHp ? 'text-rose-400' : 'text-emerald-300'}>
                  HP <span className="font-mono-num text-white">{hud.localHp}</span>
                </span>
                <span className="text-sky-300">
                  SH <span className="font-mono-num text-white">{hud.localShield}</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${hpPct}%`,
                    backgroundColor: hpPct > 50 ? '#34d399' : hpPct > 25 ? '#fbbf24' : '#fb7185',
                  }}
                />
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800/80">
                <div
                  className="h-full bg-sky-400 transition-all duration-100"
                  style={{ width: `${shPct}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center gap-1">
                <span className="font-mono-num shrink-0 text-[9px] font-bold leading-none text-amber-300">
                  L{hud.localLevel}
                </span>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                {hud.localPerks.length > 0 && (
                  <span className="font-mono-num shrink-0 text-[9px] font-semibold leading-none text-slate-300">
                    {hud.localPerks.length}P
                  </span>
                )}
              </div>
            </div>

            {/* Emote Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                setEmoteOpen((prev) => !prev);
              }}
              aria-label="Toggle emotes"
              className={`touch-none-strict flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-md active:scale-95 lg:h-10 lg:w-10 ${
                emoteOpen
                  ? 'bg-amber-400/30 text-amber-200 ring-2 ring-amber-300'
                  : 'bg-slate-950/78 text-slate-200 ring-1 ring-white/10'
              }`}
            >
              <Smile className="h-4 w-4" />
            </button>

            {/* Graphics Quality Cycle Button */}
            <button
              type="button"
              onClick={onCycleQuality}
              title={`Graphics Quality: ${graphicsQuality.toUpperCase()} (tap to cycle)`}
              aria-label={`Graphics quality ${graphicsQuality}`}
              className={`font-mono-num flex h-9 items-center justify-center rounded-lg px-2 text-[10px] font-bold tracking-wider backdrop-blur-md active:scale-95 lg:h-10 lg:px-2.5 ${
                graphicsQuality === 'low'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/45'
                  : graphicsQuality === 'medium'
                    ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/45'
                    : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/45'
              }`}
            >
              {graphicsQuality === 'low' ? 'LOW' : graphicsQuality === 'medium' ? 'MED' : 'HIGH'}
            </button>

            {/* Touch HUD Toggle (PC/testing convenience) */}
            <button
              type="button"
              onClick={onToggleTouchHud}
              title={showTouchHud ? 'Hide Touch Controls' : 'Show Touch Controls'}
              aria-label="Toggle touch HUD"
              className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-md active:scale-95 lg:h-10 lg:w-10 ${
                showTouchHud
                  ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50'
                  : 'bg-slate-950/78 text-slate-300 ring-1 ring-white/10'
              }`}
            >
              <Gamepad2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-950/78 text-slate-200 ring-1 ring-white/10 backdrop-blur-md active:scale-95 lg:h-10 lg:w-10"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-cyan-300" />
              )}
            </button>

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open settings"
                title="Settings"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-950/78 text-slate-200 ring-1 ring-white/10 backdrop-blur-md active:scale-95 lg:h-10 lg:w-10"
              >
                <Settings className="h-4 w-4 text-slate-200" />
              </button>
            )}

            <button
              type="button"
              onClick={onLeave}
              aria-label="Leave match"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-950/78 text-slate-200 ring-1 ring-white/10 backdrop-blur-md active:scale-95 lg:h-10 lg:w-10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile portrait compact HP/SH/XP card below top-right icon buttons */}
          <div
            className={`w-[144px] flex-col gap-0.5 rounded-lg bg-slate-950/78 px-2 py-1 ring-1 ring-white/10 backdrop-blur-md ${
              rotated ? 'hidden' : 'flex sm:hidden'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-semibold leading-none">
              <span className={lowHp ? 'text-rose-400' : 'text-emerald-300'}>
                HP <span className="font-mono-num text-white">{hud.localHp}</span>
              </span>
              <span className="text-sky-300">
                SH <span className="font-mono-num text-white">{hud.localShield}</span>
              </span>
              <span className="font-mono-num text-amber-300">L{hud.localLevel}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: hpPct > 50 ? '#34d399' : hpPct > 25 ? '#fbbf24' : '#fb7185',
                }}
              />
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800/80">
              <div className="h-full bg-sky-400" style={{ width: `${shPct}%` }} />
            </div>
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-slate-800/80">
              <div className="h-full bg-amber-400" style={{ width: `${xpPct}%` }} />
            </div>
          </div>

          {/* Emote & Quick Chat Popover drops downward cleanly from Top-Right */}
          {emoteOpen && (
            <div
              data-emote-ui="true"
              className="animate-feed-in grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-950/94 p-2 ring-1 ring-white/15 backdrop-blur-md"
            >
              {EMOTE_ORDER.map((id) => {
                const spec = EMOTE_MAP[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      handlePickEmote(id);
                    }}
                    className={`touch-none-strict flex h-9 items-center justify-center rounded-xl bg-slate-800/90 px-2 transition-transform active:scale-90 ${
                      spec.quick ? 'min-w-[46px]' : 'w-10 text-base'
                    }`}
                    style={{ boxShadow: `0 0 0 1px ${spec.color}77` }}
                  >
                    {spec.quick ? (
                      <span
                        className="font-display text-[10px] font-extrabold tracking-wide whitespace-nowrap"
                        style={{ color: spec.color }}
                      >
                        {spec.display}
                      </span>
                    ) : (
                      spec.display
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Compact Kill-Feed tucked cleanly below Top-Left circular radar */}
      {hud.killFeed.length > 0 && (
        <div
          className={`pointer-events-none fixed z-20 flex flex-col items-start gap-1 lg:left-4 lg:top-[142px] ${
            rotated ? 'left-3 top-[104px]' : 'left-2.5 top-[92px] sm:left-3 sm:top-[104px]'
          }`}
          style={{ marginLeft: 'var(--safe-left, 0px)', marginTop: 'var(--safe-top, 0px)' }}
        >
          {hud.killFeed.slice(0, 3).map((entry) => (
            <div
              key={entry.id}
              className="animate-feed-in flex max-w-[175px] items-center gap-1 rounded-md bg-slate-950/76 px-2 py-0.5 text-[10px] font-medium text-slate-200 ring-1 ring-white/10 backdrop-blur-sm lg:max-w-[220px] lg:text-[11px]"
            >
              <span className="truncate font-semibold" style={{ color: entry.killerColor }}>
                {entry.killerName}
              </span>
              <span className="shrink-0 rounded bg-white/10 px-1 text-[9px] font-bold uppercase text-slate-300">
                {formatKillVerb(entry.weapon)}
              </span>
              <span className="truncate font-semibold" style={{ color: entry.victimColor }}>
                {entry.victimName}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* PC Compact Weapon & Cooldown Bar (shown only when Touch HUD is hidden) */}
      {!showTouchHud && hud.phase === 'PLAYING' && !hud.replaying && (
        <div
          className="pointer-events-none fixed z-20 flex items-end gap-2"
          style={{
            right: 'calc(16px + var(--safe-right, 0px))',
            bottom: 'calc(16px + var(--safe-bottom, 0px))',
          }}
        >
          <div className="flex items-center gap-2 rounded-xl bg-slate-950/80 px-3 py-2 ring-1 ring-white/10 backdrop-blur-md">
            <div className="flex flex-col items-center gap-0.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${
                  abilityReady ? 'bg-slate-800 text-white' : 'bg-slate-900 text-slate-500 ring-white/10'
                }`}
                style={abilityReady ? { boxShadow: `0 0 0 1.5px ${heroSpec.color}` } : undefined}
              >
                {abilityReady ? (
                  <Zap className="h-4 w-4" style={{ color: heroSpec.color }} />
                ) : (
                  <span className="font-mono-num text-[11px] font-bold" style={{ color: heroSpec.color }}>
                    {Math.ceil(hud.localAbilityCooldown)}
                  </span>
                )}
              </div>
              <span className="font-mono-num text-[9px] font-bold text-slate-400">E</span>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${
                  ultReady
                    ? 'bg-amber-400/30 text-amber-200 ring-amber-300 shadow-[0_0_12px_rgba(250,204,21,0.5)]'
                    : 'bg-slate-900 text-amber-300/75 ring-white/10'
                }`}
              >
                {ultReady ? (
                  <Sparkles className="h-4 w-4 text-amber-200" />
                ) : (
                  <span className="font-mono-num text-[9px] font-bold text-amber-300">
                    {Math.floor(hud.localUltCharge)}%
                  </span>
                )}
              </div>
              <span className="font-mono-num text-[9px] font-bold text-slate-400">F</span>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${
                  dashReady ? 'bg-cyan-500/20 text-cyan-300 ring-cyan-400/50' : 'bg-slate-900 text-slate-500 ring-white/10'
                }`}
              >
                {dashReady ? (
                  <Wind className="h-4 w-4" />
                ) : (
                  <span className="font-mono-num text-[11px] font-bold text-cyan-300">
                    {Math.ceil(hud.localDashCooldown)}
                  </span>
                )}
              </div>
              <span className="font-mono-num text-[9px] font-bold text-slate-400">SPC</span>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${
                  grenadeReady ? 'bg-rose-500/20 text-rose-300 ring-rose-400/50' : 'bg-slate-900 text-slate-500 ring-white/10'
                }`}
              >
                {grenadeReady ? (
                  <Bomb className="h-4 w-4" />
                ) : (
                  <span className="font-mono-num text-[11px] font-bold text-rose-300">
                    {Math.ceil(hud.localGrenadeCooldown)}
                  </span>
                )}
              </div>
              <span className="font-mono-num text-[9px] font-bold text-slate-400">G</span>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${
                  hud.localReloading
                    ? 'bg-amber-500/25 text-amber-300 ring-amber-400/60'
                    : 'bg-slate-900 text-amber-300 ring-white/10'
                }`}
              >
                <RefreshCw className={`h-4 w-4 ${hud.localReloading ? 'animate-spin' : ''}`} />
              </div>
              <span className="font-mono-num text-[9px] font-bold text-slate-400">R</span>
            </div>
          </div>

          <div
            className="flex min-w-[144px] flex-col rounded-xl bg-slate-950/84 px-3.5 py-2 backdrop-blur-md"
            style={{ boxShadow: `0 0 0 1.5px ${wSpec.color}88` }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-extrabold tracking-wide" style={{ color: wSpec.color }}>
                {wSpec.name}
              </span>
              <span className="font-mono-num text-[9px] font-bold text-slate-400">Q / WHL</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <span className="font-mono-num text-lg font-bold leading-none text-white">
                {hud.localMag}
                <span className="text-xs font-normal text-slate-400"> / {hud.localReserve}</span>
              </span>
              <span className="font-mono-num text-[10px] text-slate-400">
                {hud.localUnlockedWeapons.length} guns
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full transition-all duration-100"
                style={{ width: `${magPct}%`, backgroundColor: wSpec.color }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking 3-Card Mid-Match Perk Picker floating cleanly under Top-Center bar */}
      {hud.localPendingPerkChoices.length > 0 && hud.phase === 'PLAYING' && (
        <div
          className="pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center px-3"
          style={{ top: 'calc(76px + var(--safe-top, 0px))' }}
          data-ui-control="true"
        >
          <div className="mb-1 flex items-center gap-1 rounded-full bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300 ring-1 ring-amber-400/50 backdrop-blur-md">
            <Sparkles className="h-3 w-3" />
            LEVEL {hud.localLevel} · PICK A PERK
          </div>
          <div className="pointer-events-auto grid w-full max-w-[420px] grid-cols-3 gap-1.5">
            {hud.localPendingPerkChoices.slice(0, 3).map((perkId, idx) => {
              const perk = PERKS[perkId];
              return (
                <button
                  key={perkId}
                  type="button"
                  onClick={() => onSelectPerk(perkId)}
                  className="flex min-h-[58px] flex-col items-center justify-center rounded-xl bg-slate-950/92 px-1.5 py-1.5 text-center backdrop-blur-md transition-transform active:scale-95 hover:bg-slate-900"
                  style={{
                    boxShadow: `0 0 0 1.5px ${perk.color}cc, 0 8px 18px -8px ${perk.color}66`,
                  }}
                >
                  <span
                    className="text-[10px] font-extrabold leading-tight lg:text-xs"
                    style={{ color: perk.color }}
                  >
                    {perk.name}
                  </span>
                  <span className="mt-0.5 text-[9px] leading-tight text-slate-200 lg:text-[10px]">
                    {perk.desc}
                  </span>
                  <span className="font-mono-num mt-0.5 hidden rounded bg-white/10 px-1 text-[8px] font-bold text-slate-300 lg:inline-block">
                    [{PERK_KEYS[idx]}]
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Epic Kill-Streak & Chaos Announcement Banner */}
      {hud.announcement && (
        <div
          key={hud.announcement.id}
          className="animate-announce pointer-events-none fixed inset-x-0 top-[24%] z-30 flex flex-col items-center justify-center px-4 text-center"
        >
          <div
            className="font-display text-[clamp(2rem,6vw,3.6rem)] font-extrabold leading-none tracking-wider drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]"
            style={{
              color: hud.announcement.color,
              textShadow: `0 0 28px ${hud.announcement.color}bb, 0 4px 12px rgba(2,6,23,0.95)`,
            }}
          >
            {hud.announcement.title}
          </div>
          {hud.announcement.subtitle && (
            <div className="mt-1 rounded-md bg-slate-950/78 px-3 py-0.5 text-[11px] font-bold tracking-widest text-white ring-1 ring-white/15 backdrop-blur-sm">
              {hud.announcement.subtitle}
            </div>
          )}
        </div>
      )}

      {/* Non-blocking Network Warning Banner */}
      {showNetWarning && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
          style={{ top: 'calc(54px + var(--safe-top, 0px))' }}
        >
          <div className="flex items-center gap-1.5 rounded-full bg-amber-950/92 px-3 py-1 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-400/50 backdrop-blur-md">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>{connectionError || connectionStatus}</span>
          </div>
        </div>
      )}

      {/* Replay Banner */}
      {hud.replaying && (
        <div
          className="pointer-events-auto fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-950/92 px-4 py-2 ring-1 ring-cyan-400/60 backdrop-blur-md"
          style={{ bottom: 'calc(16px + var(--safe-bottom, 0px))' }}
          data-ui-control="true"
        >
          <span className="flex items-center gap-1.5 text-xs font-extrabold tracking-widest text-cyan-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            KILL CAM REPLAY
          </span>
          {onStopReplay && (
            <button
              type="button"
              onClick={onStopReplay}
              className="flex h-7 items-center gap-1 rounded-full bg-slate-800 px-3 text-[11px] font-bold text-white hover:bg-slate-700 active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
              Exit
            </button>
          )}
        </div>
      )}

      {/* Respawn Countdown Overlay */}
      {!hud.localAlive && hud.phase === 'PLAYING' && !hud.replaying && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-slate-950/32">
          <div className="rounded-2xl bg-slate-950/88 px-7 py-4 text-center ring-1 ring-rose-400/40 backdrop-blur-md">
            <p className="font-display text-2xl font-bold tracking-wide text-rose-400">
              {hud.matchMode === 'last_stand' ? 'OUT' : 'ELIMINATED'}
            </p>
            {hud.matchMode === 'last_stand' ? (
              <p className="mt-1 text-xs font-medium text-slate-300">Spectating Last Stand</p>
            ) : (
              <>
                <p className="font-mono-num mt-0.5 text-3xl font-bold text-white">
                  {Math.ceil(hud.localRespawnTimer)}s
                </p>
                <p className="text-xs text-slate-400">Respawning</p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export const GameHud = React.memo(GameHudInner);
