import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Delete,
  Flame,
  Gamepad2,
  Grid3X3,
  LogOut,
  Maximize2,
  Monitor,
  Orbit,
  Play,
  Share2,
  Smartphone,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ARENA_BG_IMAGE,
  HEROES,
  HERO_LIST,
  MAPS,
  MAP_LIST,
  MAX_PLAYERS,
  ROOM_ALPHABET,
} from '../game/constants';
import {
  DeviceType,
  GameMode,
  GamePhase,
  GraphicsQuality,
  HeroId,
  LobbyMember,
  MapId,
  NetworkRole,
} from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

const QUALITY_OPTIONS: { id: GraphicsQuality; label: string; short: string }[] = [
  { id: 'low', label: 'Low', short: 'L' },
  { id: 'medium', label: 'Med', short: 'M' },
  { id: 'high', label: 'High', short: 'H' },
];

interface LobbyScreenProps {
  phase: GamePhase;
  role: NetworkRole;
  roomCode: string;
  members: LobbyMember[];
  playerName: string;
  selectedHero: HeroId;
  selectedMap: MapId;
  connectionStatus: string;
  connectionError: string | null;
  muted: boolean;
  showTouchHud: boolean;
  graphicsQuality: GraphicsQuality;
  rotated?: boolean;
  onQualityChange: (quality: GraphicsQuality) => void;
  onToggleTouchHud: () => void;
  onToggleMute: () => void;
  onRequestFullscreen: () => void;
  onNameChange: (name: string) => void;
  onHeroSelect: (hero: HeroId) => void;
  onMapSelect: (map: MapId) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onStartMatch: () => void;
  onPractice: () => void;
  onLeaveRoom: () => void;
}

const KEYPAD_ROWS = [
  ROOM_ALPHABET.slice(0, 6).split(''),
  ROOM_ALPHABET.slice(6, 12).split(''),
  ROOM_ALPHABET.slice(12, 18).split(''),
  ROOM_ALPHABET.slice(18, 24).split(''),
];

function renderDeviceBadge(deviceType?: DeviceType) {
  const isMob = deviceType === 'mob';
  return (
    <span
      className={`font-mono-num inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-bold leading-none ${
        isMob
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
          : 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
      }`}
    >
      {isMob ? <Smartphone className="h-2.5 w-2.5" /> : <Monitor className="h-2.5 w-2.5" />}
      {isMob ? 'MOB' : 'PC'}
    </span>
  );
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  phase,
  role,
  roomCode,
  members,
  playerName,
  selectedHero,
  selectedMap,
  connectionStatus,
  connectionError,
  muted,
  showTouchHud,
  graphicsQuality,
  rotated = false,
  onQualityChange,
  onToggleTouchHud,
  onToggleMute,
  onRequestFullscreen,
  onNameChange,
  onHeroSelect,
  onMapSelect,
  onCreateRoom,
  onJoinRoom,
  onStartMatch,
  onPractice,
  onLeaveRoom,
}) => {
  const renderMapIcon = (id: MapId, className = 'h-3.5 w-3.5 lg:h-4 lg:w-4') => {
    if (id === 'lava') return <Flame className={className} />;
    if (id === 'space') return <Orbit className={className} />;
    return <Grid3X3 className={className} />;
  };

  const [mode, setMode] = useState<GameMode>('online');
  const [joinOpen, setJoinOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const busy =
    connectionStatus === 'Creating room...' || connectionStatus.startsWith('Connecting to');

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleShareCode = async () => {
    const text = `Join my BATTLE ZONE CROSSPLAY room (PC & Mobile)! Code: ${roomCode}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'BATTLE ZONE CROSSPLAY', text });
        return;
      } catch {
        // Fallback to copy
      }
    }
    handleCopyCode();
  };

  const handleKeyPress = (letter: string) => {
    setCodeInput((prev) => (prev.length < 4 ? prev + letter : prev));
  };

  const handleBackspace = () => {
    setCodeInput((prev) => prev.slice(0, -1));
  };

  const handleSubmitJoin = () => {
    if (codeInput.length === 4) {
      onJoinRoom(codeInput);
    }
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-x-hidden bg-[#080e1c] text-slate-100 ${
        rotated ? 'overflow-y-auto' : 'overflow-y-auto md:overflow-hidden'
      }`}
    >
      {/* Full-bleed Arena Key Art Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <img
          src={ARENA_BG_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-38"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080e1c]/82 via-[#080e1c]/68 to-[#060b16]/92" />
      </div>

      {/* Slim Cross-Platform Header */}
      <header
        className={`relative z-10 flex shrink-0 items-center justify-between gap-x-2 gap-y-1.5 px-3 pt-safe pl-safe pr-safe sm:flex-nowrap sm:px-5 lg:px-6 lg:py-2.5 ${
          rotated ? 'flex-nowrap px-4' : 'flex-wrap'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`font-display shrink-0 whitespace-nowrap font-extrabold tracking-wide text-white sm:text-2xl ${
              rotated ? 'text-xl' : 'text-base'
            }`}
          >
            BATTLE ZONE <span className="text-cyan-400">CROSSPLAY</span>
          </div>
          <span
            className={`truncate text-xs text-slate-400 ${rotated ? 'hidden lg:inline' : 'hidden md:inline'}`}
          >
            PC &amp; Mobile Rooms · First to 10 Eliminations
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <div
            role="group"
            aria-label="Graphics quality"
            className="flex h-8 items-center rounded-lg bg-slate-900/78 p-0.5 ring-1 ring-white/10 backdrop-blur-md sm:h-9 lg:h-10"
          >
            {QUALITY_OPTIONS.map((opt) => {
              const active = graphicsQuality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onQualityChange(opt.id)}
                  title={`Graphics: ${opt.label}`}
                  aria-pressed={active}
                  className={`flex h-full items-center justify-center rounded-md px-1.5 text-[10px] font-bold transition-colors sm:px-2 lg:text-[11px] ${
                    active
                      ? opt.id === 'low'
                        ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/45'
                        : opt.id === 'medium'
                          ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/45'
                          : 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/45'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="sm:hidden">{opt.short}</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleTouchHud}
            title={showTouchHud ? 'Hide Touch Controls' : 'Show Touch Controls'}
            aria-label="Toggle touch controls"
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold ring-1 backdrop-blur-md transition-colors active:scale-95 sm:h-9 sm:px-2.5 lg:h-10 ${
              showTouchHud
                ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/45'
                : 'bg-slate-900/78 text-slate-300 ring-white/10 hover:bg-slate-800'
            }`}
          >
            <Gamepad2 className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">
              Touch HUD: {showTouchHud ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={onRequestFullscreen}
            aria-label="Toggle fullscreen"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/78 text-slate-200 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-slate-800 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
          >
            <Maximize2 className="h-4 w-4 text-slate-300" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/78 text-slate-200 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-slate-800 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-300" />
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Grid: Stacks cleanly on portrait phones, single-screen wide grid on landscape/tablet/desktop */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 items-center px-3 pb-safe pl-safe pr-safe pt-2 sm:px-5 lg:px-6 lg:pb-5">
        {phase === 'STAGING' ? (
          <div
            className={`grid w-full gap-3 rounded-2xl bg-slate-950/82 p-3.5 ring-1 ring-white/10 backdrop-blur-xl lg:max-h-[470px] lg:gap-5 lg:p-5 ${
              rotated
                ? 'max-h-[348px] grid-cols-12'
                : 'grid-cols-1 md:max-h-[348px] md:grid-cols-12'
            }`}
          >
            {/* Left Staging Column: Room Code + Map Selector */}
            <div
              className={`flex min-h-0 flex-col justify-between gap-2.5 ${
                rotated ? 'col-span-5' : 'md:col-span-5'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-cyan-300">
                      {role === 'host' ? 'Cross-Play Host Active' : 'Connected to Cross-Play Room'}
                    </p>
                    <h1 className="font-display text-2xl font-extrabold leading-tight tracking-wide text-white lg:text-3xl">
                      Squad Lobby
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-medium text-slate-200 ring-1 ring-white/10 hover:bg-slate-800 active:scale-95 whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Leave
                  </button>
                </div>

                <div className="mt-2.5 flex flex-col items-center rounded-xl bg-slate-900/90 px-3 py-2.5 ring-1 ring-cyan-400/25 lg:mt-4 lg:py-4">
                  <span className="text-[10px] font-medium text-slate-400">
                    Share Code (PC &amp; Mobile)
                  </span>
                  <div className="font-mono-num mt-0.5 pl-[0.26em] text-3xl font-bold tracking-[0.26em] text-cyan-300 lg:text-4xl">
                    {roomCode}
                  </div>
                  <div className="mt-2 flex w-full items-center gap-2 lg:mt-3">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-800 text-xs font-semibold text-white hover:bg-slate-700 active:scale-95 whitespace-nowrap lg:h-10"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-cyan-300" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleShareCode}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-500/20 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/35 hover:bg-cyan-500/30 active:scale-95 whitespace-nowrap lg:h-10"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-slate-400 lg:text-xs">
                  <span>Arena Map</span>
                  <span style={{ color: MAPS[selectedMap].accent }}>
                    {MAPS[selectedMap].hazardLabel}
                  </span>
                </div>
                {role === 'host' ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {MAP_LIST.map((map) => {
                      const active = selectedMap === map.id;
                      return (
                        <button
                          key={map.id}
                          type="button"
                          onClick={() => onMapSelect(map.id)}
                          className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-center transition-all active:scale-95 lg:h-14 ${
                            active
                              ? 'bg-slate-800/95 text-white'
                              : 'bg-slate-900/75 text-slate-400 ring-1 ring-white/10 hover:text-slate-200'
                          }`}
                          style={
                            active
                              ? {
                                  boxShadow: `0 0 0 2px ${map.accent}, 0 0 14px -5px ${map.accent}aa`,
                                }
                              : undefined
                          }
                        >
                          <span style={{ color: active ? map.accent : undefined }}>
                            {renderMapIcon(map.id)}
                          </span>
                          <span className="text-[10px] font-bold leading-none">{map.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className="flex h-11 items-center justify-between rounded-lg bg-slate-900/85 px-3 text-xs ring-1 ring-white/10"
                    style={{ boxShadow: `0 0 0 1px ${MAPS[selectedMap].accent}55` }}
                  >
                    <span className="flex items-center gap-1.5 font-semibold text-white">
                      <span style={{ color: MAPS[selectedMap].accent }}>
                        {renderMapIcon(selectedMap)}
                      </span>
                      {MAPS[selectedMap].name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {MAPS[selectedMap].shortDesc}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Staging Column: Players 2x2 with PC/MOB badges + Start Match */}
            <div
              className={`flex min-h-0 flex-col justify-between gap-2.5 ${
                rotated ? 'col-span-7' : 'md:col-span-7'
              }`}
            >
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    Players ({members.length}/{MAX_PLAYERS})
                  </span>
                  <span>First to 10 Kills</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {Array.from({ length: MAX_PLAYERS }).map((_, idx) => {
                    const member = members[idx];
                    if (!member) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="flex h-16 items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-slate-900/40 text-xs font-medium text-slate-500 lg:h-20"
                        >
                          Open Slot
                        </div>
                      );
                    }
                    const hero = HEROES[member.heroId];
                    return (
                      <div
                        key={member.id}
                        className="flex h-16 items-center gap-2.5 rounded-xl bg-slate-900/85 p-2 ring-1 ring-white/10 lg:h-20 lg:gap-3"
                      >
                        <div
                          className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-slate-800 lg:h-14 lg:w-14"
                          style={{ boxShadow: `0 0 0 2px ${hero.color}` }}
                        >
                          {!imgErrors[hero.id] ? (
                            <img
                              src={hero.avatar}
                              alt={hero.name}
                              referrerPolicy="no-referrer"
                              onError={() => setImgErrors((p) => ({ ...p, [hero.id]: true }))}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-full w-full items-center justify-center text-base font-bold text-white"
                              style={{ backgroundColor: hero.darkTint }}
                            >
                              {hero.name[0]}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-white">
                              {member.name}
                            </p>
                            {renderDeviceBadge(member.deviceType)}
                          </div>
                          <p className="truncate text-[11px] text-slate-400">
                            {hero.name}
                            {member.isHost ? ' · Host' : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {role === 'host' ? (
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 text-sm font-bold text-slate-950 transition-all hover:bg-cyan-300 active:scale-[0.98] lg:h-13 lg:text-base"
                >
                  <Play className="h-4 w-4 fill-slate-950 lg:h-5 lg:w-5" />
                  Start Match
                </button>
              ) : (
                <div className="flex h-11 w-full items-center justify-center rounded-xl bg-slate-900 text-xs font-medium text-cyan-200 ring-1 ring-white/10 lg:h-13 lg:text-sm">
                  Waiting for host to start the match...
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Responsive Cross-Platform Lobby Grid */
          <div
            className={`grid w-full gap-3 lg:max-h-[500px] lg:gap-5 ${
              rotated
                ? 'max-h-[348px] grid-cols-12'
                : 'grid-cols-1 md:max-h-[348px] md:grid-cols-12'
            }`}
          >
            {/* Left Column: Callsign + Hero 2x2 + Map 3-Card Row */}
            <section
              className={`flex min-h-0 flex-col justify-between gap-2.5 rounded-2xl bg-slate-950/80 p-3 ring-1 ring-white/10 backdrop-blur-xl lg:p-5 ${
                rotated ? 'col-span-7' : 'md:col-span-7'
              }`}
            >
              {/* Callsign row */}
              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="player-name"
                  className="shrink-0 text-[11px] font-semibold text-slate-300 lg:text-xs"
                >
                  Callsign
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={14}
                  value={playerName}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder="Enter name"
                  className="h-9 min-w-0 flex-1 rounded-lg bg-slate-900/95 px-3 text-sm font-semibold text-white placeholder-slate-500 ring-1 ring-white/15 focus:outline-none focus:ring-2 focus:ring-cyan-400 lg:h-10"
                />
              </div>

              {/* Hero Selector 2x2 */}
              <div className="flex min-h-0 flex-1 flex-col justify-center">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">Hero</span>
                  <span className="truncate text-slate-400">
                    {HEROES[selectedHero].name} · {HEROES[selectedHero].traitLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 lg:gap-2.5">
                  {HERO_LIST.map((hero) => {
                    const active = selectedHero === hero.id;
                    return (
                      <button
                        key={hero.id}
                        type="button"
                        onClick={() => onHeroSelect(hero.id)}
                        className={`group flex h-[54px] items-center gap-2 rounded-xl p-1.5 text-left transition-all active:scale-[0.98] lg:h-[76px] lg:gap-3 lg:p-2 ${
                          active
                            ? 'bg-slate-800/95'
                            : 'bg-slate-900/75 ring-1 ring-white/10 hover:bg-slate-800/60'
                        }`}
                        style={
                          active
                            ? {
                                boxShadow: `0 0 0 2px ${hero.color}, 0 0 18px -6px ${hero.color}88`,
                              }
                            : undefined
                        }
                      >
                        <div
                          className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-950 lg:h-14 lg:w-14"
                          style={{ boxShadow: `0 0 0 1.5px ${hero.color}99` }}
                        >
                          {!imgErrors[hero.id] ? (
                            <img
                              src={hero.avatar}
                              alt={hero.name}
                              referrerPolicy="no-referrer"
                              onError={() => setImgErrors((p) => ({ ...p, [hero.id]: true }))}
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div
                              className="flex h-full w-full items-center justify-center text-sm font-bold text-white"
                              style={{ backgroundColor: hero.darkTint }}
                            >
                              {hero.name[0]}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold leading-tight text-white lg:text-sm">
                            {hero.name}
                          </p>
                          <p
                            className="truncate text-[10px] font-medium leading-tight"
                            style={{ color: hero.color }}
                          >
                            {hero.traitLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Map Selector 3-Card Row */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">Arena Map</span>
                  <span style={{ color: MAPS[selectedMap].accent }}>
                    {MAPS[selectedMap].shortDesc}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 lg:gap-2">
                  {MAP_LIST.map((map) => {
                    const active = selectedMap === map.id;
                    return (
                      <button
                        key={map.id}
                        type="button"
                        onClick={() => onMapSelect(map.id)}
                        className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-center transition-all active:scale-[0.97] lg:h-[62px] lg:gap-1 ${
                          active
                            ? 'bg-slate-800/95 text-white'
                            : 'bg-slate-900/75 text-slate-400 ring-1 ring-white/10 hover:bg-slate-800/60 hover:text-slate-200'
                        }`}
                        style={
                          active
                            ? {
                                boxShadow: `0 0 0 2px ${map.accent}, 0 0 16px -6px ${map.accent}aa`,
                              }
                            : undefined
                        }
                      >
                        <span style={{ color: active ? map.accent : undefined }}>
                          {renderMapIcon(map.id)}
                        </span>
                        <span className="text-[10px] font-bold leading-none lg:text-xs">
                          {map.name}
                        </span>
                        <span className="hidden text-[10px] leading-none opacity-80 lg:block">
                          {map.hazardLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right Column: Mode Selector + Create/Join or Solo Actions */}
            <section
              className={`flex min-h-0 flex-col justify-between gap-2 rounded-2xl bg-slate-950/80 p-3 ring-1 ring-white/10 backdrop-blur-xl lg:p-5 ${
                rotated ? 'col-span-5' : 'md:col-span-5'
              }`}
            >
              {!joinOpen ? (
                <div className="flex h-full flex-col justify-between gap-2.5">
                  <div>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1 ring-1 ring-white/10">
                      <button
                        type="button"
                        onClick={() => setMode('online')}
                        className={`flex h-10 flex-col items-center justify-center rounded-lg px-2 text-center transition-all lg:h-12 ${
                          mode === 'online'
                            ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-400/50'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1 text-[11px] font-bold whitespace-nowrap lg:text-xs">
                          <Users className="h-3.5 w-3.5" />
                          Cross-Play
                        </span>
                        <span className="text-[9px] leading-none opacity-80 lg:text-[10px]">
                          PC &amp; Mobile
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMode('solo')}
                        className={`flex h-10 flex-col items-center justify-center rounded-lg px-2 text-center transition-all lg:h-12 ${
                          mode === 'solo'
                            ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/50'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1 text-[11px] font-bold whitespace-nowrap lg:text-xs">
                          <Bot className="h-3.5 w-3.5" />
                          Solo vs Bots
                        </span>
                        <span className="text-[9px] leading-none opacity-80 lg:text-[10px]">
                          Practice
                        </span>
                      </button>
                    </div>

                    {connectionError && (
                      <div className="mt-2 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 ring-1 ring-rose-400/30">
                        {connectionError}
                      </div>
                    )}
                  </div>

                  {mode === 'online' ? (
                    <div className="flex flex-1 flex-col justify-center gap-2 lg:gap-3">
                      <p className="text-[11px] leading-snug text-slate-300 lg:text-xs">
                        PC and Mobile players join the same 4-letter room code with device badges and fair mobile aim-assist.
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onCreateRoom}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 text-sm font-bold text-slate-950 transition-all hover:bg-cyan-300 active:scale-[0.98] disabled:opacity-60 lg:h-13 lg:text-base"
                      >
                        <Users className="h-4 w-4 lg:h-5 lg:w-5" />
                        {busy && connectionStatus === 'Creating room...'
                          ? 'Creating...'
                          : 'Create Battle Room'}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setJoinOpen(true)}
                        className="flex h-10 w-full items-center justify-center rounded-xl bg-slate-800 px-4 text-xs font-semibold text-white ring-1 ring-white/15 transition-all hover:bg-slate-700 active:scale-[0.98] disabled:opacity-60 lg:h-12 lg:text-sm"
                      >
                        Join Friend&apos;s Room
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col justify-center gap-2 lg:gap-3">
                      <div className="rounded-xl bg-slate-900/90 p-2.5 ring-1 ring-emerald-400/20 lg:p-3.5">
                        <div className="text-[11px] font-semibold text-emerald-300 lg:text-xs">
                          3 Smart AI Opponents
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-300 lg:mt-1 lg:text-xs">
                          Bots take cover, grab heavy drops, dodge hazards, throw grenades, and stay in the safe zone.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onPractice}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-slate-950 transition-all hover:bg-emerald-300 active:scale-[0.98] lg:h-13 lg:text-base"
                      >
                        <Play className="h-4 w-4 fill-slate-950 lg:h-5 lg:w-5" />
                        Start Solo Match
                      </button>
                    </div>
                  )}

                  <p className="hidden text-[11px] leading-tight text-slate-400 lg:block">
                    PC: WASD/Arrows move · Mouse aim · LMB shoot · Space dash · G grenade · R reload · Q/Wheel swap.
                  </p>
                </div>
              ) : (
                <div className="flex h-full min-h-0 flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold leading-none text-white lg:text-xl">
                      Enter Room Code
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setJoinOpen(false);
                        setCodeInput('');
                      }}
                      className="text-xs font-medium text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className={`font-mono-num flex h-9 items-center justify-center rounded-lg text-lg font-bold lg:h-11 lg:text-xl ${
                          codeInput[i]
                            ? 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/50'
                            : 'bg-slate-900 text-slate-600 ring-1 ring-white/10'
                        }`}
                      >
                        {codeInput[i] || '·'}
                      </div>
                    ))}
                  </div>

                  {connectionError && (
                    <div className="rounded-md bg-rose-500/15 px-2 py-1 text-[10px] font-medium text-rose-200 ring-1 ring-rose-400/30">
                      {connectionError}
                    </div>
                  )}

                  <div className="flex flex-col gap-1">
                    {KEYPAD_ROWS.map((row, ri) => (
                      <div key={ri} className="grid grid-cols-6 gap-1">
                        {row.map((letter) => (
                          <button
                            key={letter}
                            type="button"
                            onClick={() => handleKeyPress(letter)}
                            className="font-mono-num flex h-8 min-w-0 items-center justify-center rounded-md bg-slate-800/90 text-xs font-bold text-slate-100 ring-1 ring-white/10 active:scale-95 active:bg-cyan-400 active:text-slate-950 lg:h-10 lg:text-sm"
                          >
                            {letter}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleBackspace}
                      aria-label="Delete letter"
                      className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-200 ring-1 ring-white/10 active:scale-95 lg:h-11"
                    >
                      <Delete className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={codeInput.length !== 4 || busy}
                      onClick={handleSubmitJoin}
                      className="flex h-9 flex-1 items-center justify-center rounded-lg bg-cyan-400 text-xs font-bold text-slate-950 hover:bg-cyan-300 active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500 lg:h-11 lg:text-sm"
                    >
                      {busy ? 'Connecting...' : 'Join Room'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
