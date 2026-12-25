import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LobbyScreen } from './components/LobbyScreen';
import { TouchControls } from './components/TouchControls';
import { TutorialOverlay, TutorialProgress } from './components/TutorialOverlay';
import type { MatchRewardsBanner } from './components/VictoryScreen';
import { gameAudio } from './game/audio';
import {
  BASE_WEAPON_ORDER,
  DASH_COOLDOWN,
  GRENADE_COOLDOWN,
  HEROES,
  ROOM_ALPHABET,
  WEAPONS,
} from './game/constants';

const ProfileModal = lazy(() =>
  import('./components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const VictoryScreen = lazy(() =>
  import('./components/VictoryScreen').then((m) => ({ default: m.VictoryScreen }))
);
import { GameEngine } from './game/engine';
import { setHapticsEnabled } from './game/haptics';
import {
  ProgressionData,
  claimDailyQuest,
  loadProgression,
  recordMatchResult,
  selectOrBuyCosmetic,
} from './game/progression';
import { GameSettings, getShakeScale, loadSettings, saveSettings } from './game/settings';
import { useIsPortrait } from './game/viewport';
import {
  BotDifficulty,
  GamePhase,
  GraphicsQuality,
  HeroId,
  HudSnapshot,
  LobbyMember,
  MapId,
  MatchMode,
  MutatorId,
  NetworkRole,
  PerkId,
} from './game/types';

const QUALITY_ORDER: GraphicsQuality[] = ['low', 'medium', 'high'];
const VALID_HEROES: HeroId[] = ['commando', 'cyborg', 'shadow', 'medic', 'pyro', 'volt'];
const VALID_MAPS: MapId[] = ['neon', 'lava', 'space', 'cyber', 'sky'];
const VALID_MODES: MatchMode[] = ['ffa', 'tdm', 'koth', 'last_stand', 'gun_game', 'zombie'];
const VALID_MUTATORS: MutatorId[] = [
  'none',
  'random',
  'one_shot',
  'bouncing',
  'double_speed',
  'vampire_all',
  'black_hole',
];

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches
  );
}

function detectDefaultGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  try {
    const saved = localStorage.getItem('bzm_graphics_quality');
    if (saved === 'low' || saved === 'medium' || saved === 'high') return saved;
  } catch {
    // ignore storage errors
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const lowCores =
    typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  if (lowMemory || lowCores) return 'low';
  if (detectTouchDevice()) return 'medium';
  return 'high';
}

async function toggleFullscreenSafe(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen?.();
      return;
    }
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (docEl.requestFullscreen) {
      await docEl.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    } else if (docEl.webkitRequestFullscreen) {
      await docEl.webkitRequestFullscreen();
    }
  } catch {
    // Fullscreen may be blocked in embedded previews or unsupported browsers
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'LOBBY',
  mapId: 'neon',
  matchMode: 'ffa',
  mutator: 'none',
  localId: 'local',
  roomCode: '',
  role: 'none',
  winnerId: null,
  winnerTeam: null,
  teamKills: [0, 0],
  kothOwnerTeam: null,
  kothContested: false,
  zombieWave: 0,
  zombiesRemaining: 0,
  matchTime: 0,
  matchAwards: [],
  hasReplay: false,
  replaying: false,
  players: [],
  localHeroId: 'commando',
  localWeapon: 'rifle',
  localUnlockedWeapons: [...BASE_WEAPON_ORDER],
  localMag: WEAPONS.rifle.magSize,
  localMagMax: WEAPONS.rifle.magSize,
  localReserve: WEAPONS.rifle.reserveMax,
  localReloading: false,
  localReloadProgress: 0,
  localDashCooldown: 0,
  localDashMaxCooldown: DASH_COOLDOWN,
  localAbilityCooldown: 0,
  localAbilityMaxCooldown: HEROES.commando.abilityCooldown,
  localUltCharge: 0,
  localGrenadeCooldown: 0,
  localGrenadeMaxCooldown: GRENADE_COOLDOWN,
  localComebackActive: false,
  localHp: 100,
  localMaxHp: 100,
  localShield: 25,
  localMaxShield: 50,
  localXp: 0,
  localNextLevelXp: 60,
  localLevel: 1,
  localPerks: [],
  localPendingPerkChoices: [],
  localAlive: true,
  localRespawnTimer: 0,
  localKills: 0,
  localOutsideZone: false,
  zoneRadius: 900,
  zoneStage: 1,
  activeChaos: null,
  announcement: null,
  killFeed: [],
};

export default function App() {
  const isPortrait = useIsPortrait();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [role, setRole] = useState<NetworkRole>('none');
  const [roomCode, setRoomCode] = useState('');
  const [members, setMembers] = useState<LobbyMember[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [progression, setProgression] = useState<ProgressionData>(() => loadProgression());
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [tutorialProgress, setTutorialProgress] = useState<TutorialProgress>({
    moved: false,
    fired: false,
    dashed: false,
    ability: false,
  });
  const [lastRewards, setLastRewards] = useState<MatchRewardsBanner | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [updateWorker, setUpdateWorker] = useState<ServiceWorker | null>(null);
  const [initialJoinCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const raw = new URLSearchParams(window.location.search).get('room') || '';
      const clean = raw
        .toUpperCase()
        .split('')
        .filter((ch) => ROOM_ALPHABET.includes(ch))
        .join('')
        .slice(0, 4);
      return clean.length === 4 ? clean : '';
    } catch {
      return '';
    }
  });

  const [showTouchHud, setShowTouchHud] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('bzm_touch_hud');
      if (saved === 'on') return true;
      if (saved === 'off') return false;
    } catch {
      // ignore
    }
    return detectTouchDevice();
  });
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('bzm_player_name') || 'Vanguard';
    } catch {
      return 'Vanguard';
    }
  });
  const [selectedHero, setSelectedHero] = useState<HeroId>(() => {
    try {
      const saved = localStorage.getItem('bzm_hero_id') as HeroId | null;
      if (saved && VALID_HEROES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'commando';
  });
  const [selectedMap, setSelectedMap] = useState<MapId>(() => {
    try {
      const saved = localStorage.getItem('bzm_map_id') as MapId | null;
      if (saved && VALID_MAPS.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'neon';
  });
  const [matchMode, setMatchMode] = useState<MatchMode>(() => {
    try {
      const saved = localStorage.getItem('bzm_match_mode') as MatchMode | null;
      if (saved && VALID_MODES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'ffa';
  });
  const [mutator, setMutator] = useState<MutatorId>(() => {
    try {
      const saved = localStorage.getItem('bzm_mutator') as MutatorId | null;
      if (saved && VALID_MUTATORS.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'none';
  });
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>(() => {
    try {
      const saved = localStorage.getItem('bzm_bot_diff');
      if (saved === 'easy' || saved === 'normal' || saved === 'hard') return saved;
    } catch {
      // ignore
    }
    return 'normal';
  });
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() =>
    detectDefaultGraphicsQuality()
  );
  const [connectionStatus, setConnectionStatus] = useState('idle');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, {
      onHudUpdate: (snap) => {
        setHud(snap);
        setPhase((prev) => (prev === snap.phase ? prev : snap.phase));
      },
      onLobbyUpdate: (
        nextMembers,
        nextPhase,
        nextCode,
        nextRole,
        nextMapId,
        nextMatchMode,
        nextMutator
      ) => {
        setMembers(nextMembers);
        setPhase(nextPhase);
        setRoomCode(nextCode);
        setRole(nextRole);
        setSelectedMap(nextMapId);
        setMatchMode(nextMatchMode);
        setMutator(nextMutator);
      },
      onConnectionStatus: (status, err) => {
        setConnectionStatus(status);
        setConnectionError(err || null);
      },
      onMatchEnd: (summary) => {
        const res = recordMatchResult({
          won: summary.won,
          kills: summary.kills,
          deaths: summary.deaths,
          damage: summary.damageDealt,
          bestStreak: summary.bestStreak,
          heroId: summary.heroId,
          mode: summary.mode,
          zombieWave: summary.zombieWave,
          railgunKills: summary.isRailgunKills,
          bossKills: summary.bossKills,
          abilitiesUsed: summary.abilitiesUsed,
        });
        setProgression(res.data);
        setLastRewards({
          earnedXp: res.earnedXp,
          earnedCoins: res.earnedCoins,
          leveledUp: res.leveledUp,
          newAchievements: res.newAchievements,
          winStreak: res.data.winStreak,
        });
      },
    });
    engineRef.current = engine;
    engine.setGraphicsQuality(graphicsQuality);
    engine.setBotDifficulty(botDifficulty);
    engine.setShakeScale(getShakeScale(settings.shakeLevel));
    engine.setCosmetics(
      progression.selectedSkin,
      progression.selectedTrail,
      progression.selectedKillEffect
    );
    engine.start();

    let settleTimer: number | undefined;
    const onResize = () => {
      engine.resize();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => engine.resize(true), 120);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onResize);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      vv?.removeEventListener('resize', onResize);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setCosmetics(
      progression.selectedSkin,
      progression.selectedTrail,
      progression.selectedKillEffect
    );
  }, [progression.selectedSkin, progression.selectedTrail, progression.selectedKillEffect]);

  useEffect(() => {
    gameAudio.setSfxVolume(settings.sfxVolume);
    gameAudio.setMusicVolume(settings.musicVolume);
    setHapticsEnabled(settings.vibration);
    engineRef.current?.setShakeScale(getShakeScale(settings.shakeLevel));
  }, [settings.sfxVolume, settings.musicVolume, settings.vibration, settings.shakeLevel]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onSwUpdate = (e: Event) => {
      const worker = (e as CustomEvent<{ worker?: ServiceWorker }>).detail?.worker;
      if (worker) setUpdateWorker(worker);
    };
    const onControllerChange = () => {
      window.location.reload();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('bz-sw-update', onSwUpdate);
    navigator.serviceWorker?.addEventListener('controllerchange', onControllerChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('bz-sw-update', onSwUpdate);
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const showTutorial = phase === 'PLAYING' && role === 'practice' && !settings.tutorialDone && !hud.replaying;

  const markTutorialStep = useCallback((step: keyof TutorialProgress) => {
    setTutorialProgress((prev) => (prev[step] ? prev : { ...prev, [step]: true }));
  }, []);

  useEffect(() => {
    if (!showTutorial) return;
    if (
      tutorialProgress.moved &&
      tutorialProgress.fired &&
      tutorialProgress.dashed &&
      tutorialProgress.ability
    ) {
      setSettings((prev) => {
        const next = { ...prev, tutorialDone: true };
        saveSettings(next);
        return next;
      });
    }
  }, [showTutorial, tutorialProgress]);

  useEffect(() => {
    if (!showTutorial) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
        markTutorialStep('moved');
      } else if (k === ' ' || k === 'shift') {
        markTutorialStep('dashed');
      } else if (k === 'e') {
        markTutorialStep('ability');
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest('[data-ui-control="true"]')) return;
      markTutorialStep('fired');
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [showTutorial, markTutorialStep]);

  useEffect(() => {
    engineRef.current?.resize(true);
  }, [isPortrait]);

  useEffect(() => {
    if (phase !== 'PLAYING' || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    let sentinel: WakeLockSentinel | null = null;
    let active = true;

    const requestWakeLock = async () => {
      if (!active || document.hidden) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (!active) {
          void next.release().catch(() => {
            // Ignore release errors
          });
          return;
        }
        sentinel = next;
      } catch {
        // Ignore wake lock failures (battery saver, unsupported, or denied)
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) void requestWakeLock();
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) {
        void sentinel.release().catch(() => {
          // Ignore release errors
        });
        sentinel = null;
      }
    };
  }, [phase]);

  const handleToggleTouchHud = () => {
    setShowTouchHud((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('bzm_touch_hud', next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleQualityChange = (next: GraphicsQuality) => {
    setGraphicsQuality(next);
    engineRef.current?.setGraphicsQuality(next);
    try {
      localStorage.setItem('bzm_graphics_quality', next);
    } catch {
      // ignore
    }
  };

  const handleCycleQuality = () => {
    const idx = QUALITY_ORDER.indexOf(graphicsQuality);
    const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    handleQualityChange(next);
  };

  const handleNameChange = (name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem('bzm_player_name', name);
    } catch {
      // ignore
    }
  };

  const handleHeroSelect = (hero: HeroId) => {
    setSelectedHero(hero);
    try {
      localStorage.setItem('bzm_hero_id', hero);
    } catch {
      // ignore
    }
  };

  const handleMapSelect = (map: MapId) => {
    setSelectedMap(map);
    engineRef.current?.setMap(map);
    try {
      localStorage.setItem('bzm_map_id', map);
    } catch {
      // ignore
    }
  };

  const handleMatchModeChange = (next: MatchMode) => {
    setMatchMode(next);
    engineRef.current?.setMatchMode(next);
    try {
      localStorage.setItem('bzm_match_mode', next);
    } catch {
      // ignore
    }
  };

  const handleMutatorChange = (next: MutatorId) => {
    setMutator(next);
    engineRef.current?.setMutator(next);
    try {
      localStorage.setItem('bzm_mutator', next);
    } catch {
      // ignore
    }
  };

  const handleBotDifficultyChange = (next: BotDifficulty) => {
    setBotDifficulty(next);
    engineRef.current?.setBotDifficulty(next);
    try {
      localStorage.setItem('bzm_bot_diff', next);
    } catch {
      // ignore
    }
  };

  const handleClaimQuest = (questId: string) => {
    setProgression(claimDailyQuest(questId));
  };

  const handleCosmeticAction = (kind: 'skin' | 'trail' | 'killEffect', id: string) => {
    setProgression(selectOrBuyCosmetic(kind, id));
  };

  const handleToggleMute = () => {
    gameAudio.unlock();
    setMuted(gameAudio.toggleMute());
  };

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleSkipTutorial = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, tutorialDone: true };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleReplayTutorial = useCallback(() => {
    setTutorialProgress({ moved: false, fired: false, dashed: false, ability: false });
    setSettings((prev) => {
      const next = { ...prev, tutorialDone: false };
      saveSettings(next);
      return next;
    });
    setSettingsOpen(false);
  }, []);

  const handleCreateRoom = () => {
    setConnectionError(null);
    setLastRewards(null);
    const safeMode = matchMode === 'zombie' ? 'ffa' : matchMode;
    if (safeMode !== matchMode) setMatchMode(safeMode);
    void engineRef.current?.createRoom(playerName, selectedHero, selectedMap, safeMode, mutator);
  };

  const handleJoinRoom = (code: string) => {
    setConnectionError(null);
    setLastRewards(null);
    void engineRef.current?.joinRoom(code, playerName, selectedHero);
  };

  const handlePractice = () => {
    setConnectionError(null);
    setLastRewards(null);
    engineRef.current?.startPracticeMatch(
      playerName,
      selectedHero,
      selectedMap,
      matchMode,
      mutator,
      botDifficulty
    );
  };

  const handleStartMatch = () => {
    setLastRewards(null);
    engineRef.current?.startHostMatch();
  };

  const handleToggleReady = useCallback(() => {
    engineRef.current?.toggleReady();
  }, []);

  const handleApplyUpdate = useCallback(() => {
    if (!updateWorker) return;
    updateWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [updateWorker]);

  const handlePlayAgain = () => {
    setLastRewards(null);
    engineRef.current?.playAgain();
  };

  const handleSelectPerk = useCallback((perk: PerkId) => {
    engineRef.current?.selectPerk(perk);
  }, []);

  const handleEmote = useCallback((emote: Parameters<GameEngine['triggerEmote']>[0]) => {
    engineRef.current?.triggerEmote(emote);
  }, []);

  const handleStopReplay = useCallback(() => {
    engineRef.current?.stopReplay();
  }, []);

  const handleTouchMove = useCallback((dx: number, dy: number) => {
    if (Math.hypot(dx, dy) > 0.25) markTutorialStep('moved');
    engineRef.current?.setTouchMove(dx, dy);
  }, [markTutorialStep]);

  const handleTouchAimVector = useCallback((active: boolean, dx: number, dy: number) => {
    engineRef.current?.setTouchAimVector(active, dx, dy);
  }, []);

  const handleTouchFireChange = useCallback((firing: boolean) => {
    if (firing) markTutorialStep('fired');
    engineRef.current?.setTouchFiring(firing);
  }, [markTutorialStep]);

  const handleTouchTapShot = useCallback(() => {
    markTutorialStep('fired');
    engineRef.current?.triggerTapShot();
  }, [markTutorialStep]);

  const handleTouchDash = useCallback(() => {
    markTutorialStep('dashed');
    engineRef.current?.triggerDash();
  }, [markTutorialStep]);

  const handleTouchAbility = useCallback(() => {
    markTutorialStep('ability');
    engineRef.current?.triggerAbility();
  }, [markTutorialStep]);

  const handleTouchUlt = useCallback(() => {
    engineRef.current?.triggerUlt();
  }, []);

  const handleTouchReload = useCallback(() => {
    engineRef.current?.triggerReload();
  }, []);

  const handleTouchGrenade = useCallback(() => {
    engineRef.current?.triggerGrenade();
  }, []);

  const handleTouchSwapWeapon = useCallback(() => {
    engineRef.current?.swapWeapon();
  }, []);

  const handleLeave = useCallback(() => {
    setConnectionError(null);
    setConnectionStatus('idle');
    setLastRewards(null);
    engineRef.current?.leaveToLobby();
  }, []);

  const hasClaimableQuest = progression.dailyQuests.some(
    (q) => !q.claimed && q.progress >= q.target
  );

  return (
    <div
      className={
        isPortrait
          ? 'app-rotated bg-[#080e1c]'
          : 'relative h-[100dvh] w-full overflow-hidden bg-[#080e1c]'
      }
    >
      {/* Dedicated Full-Viewport HTML5 Game Canvas */}
      <canvas ref={canvasRef} className="touch-none-strict block h-full w-full" />

      {/* Cross-Platform Lobby / Room Staging Overlay */}
      {(phase === 'LOBBY' || phase === 'STAGING') && (
        <div className="fixed inset-0 z-30">
          <LobbyScreen
            phase={phase}
            role={role}
            roomCode={roomCode}
            localPeerId={hud.localId}
            initialJoinCode={initialJoinCode}
            members={members}
            playerName={playerName}
            selectedHero={selectedHero}
            selectedMap={selectedMap}
            matchMode={matchMode}
            mutator={mutator}
            botDifficulty={botDifficulty}
            accountLevel={progression.level}
            coins={progression.coins}
            hasClaimableQuest={hasClaimableQuest}
            connectionStatus={connectionStatus}
            connectionError={connectionError}
            muted={muted}
            showTouchHud={showTouchHud}
            graphicsQuality={graphicsQuality}
            rotated={isPortrait}
            onQualityChange={handleQualityChange}
            onToggleTouchHud={handleToggleTouchHud}
            onToggleMute={handleToggleMute}
            onRequestFullscreen={() => void toggleFullscreenSafe()}
            onOpenProfile={() => setProfileOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onNameChange={handleNameChange}
            onHeroSelect={handleHeroSelect}
            onMapSelect={handleMapSelect}
            onMatchModeChange={handleMatchModeChange}
            onMutatorChange={handleMutatorChange}
            onBotDifficultyChange={handleBotDifficultyChange}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onStartMatch={handleStartMatch}
            onToggleReady={handleToggleReady}
            onPractice={handlePractice}
            onLeaveRoom={handleLeave}
          />
        </div>
      )}

      {/* Profile, Loadout Shop, Daily Quests & Achievements Modal */}
      {profileOpen && (phase === 'LOBBY' || phase === 'STAGING') && (
        <Suspense fallback={null}>
          <ProfileModal
            progression={progression}
            onClose={() => setProfileOpen(false)}
            onClaimQuest={handleClaimQuest}
            onCosmeticAction={handleCosmeticAction}
          />
        </Suspense>
      )}

      {/* Active Match HUD + Automatic Dual Controls (PC + optional/auto Touch HUD) */}
      {phase === 'PLAYING' && (
        <>
          <GameHud
            hud={hud}
            muted={muted}
            showTouchHud={showTouchHud}
            graphicsQuality={graphicsQuality}
            rotated={isPortrait}
            connectionStatus={connectionStatus}
            connectionError={connectionError}
            onCycleQuality={handleCycleQuality}
            onToggleTouchHud={handleToggleTouchHud}
            onToggleMute={handleToggleMute}
            onOpenSettings={() => setSettingsOpen(true)}
            onLeave={handleLeave}
            onSelectPerk={handleSelectPerk}
            onEmote={handleEmote}
            onStopReplay={handleStopReplay}
          />
          {showTutorial && (
            <TutorialOverlay
              progress={tutorialProgress}
              isTouch={showTouchHud}
              onSkip={handleSkipTutorial}
            />
          )}
          {showTouchHud && !hud.replaying && (
            <TouchControls
              rotated={isPortrait}
              heroId={hud.localHeroId}
              weapon={hud.localWeapon}
              unlockedWeapons={hud.localUnlockedWeapons}
              mag={hud.localMag}
              magMax={hud.localMagMax}
              reserve={hud.localReserve}
              reloading={hud.localReloading}
              reloadProgress={hud.localReloadProgress}
              dashCooldown={hud.localDashCooldown}
              dashMaxCooldown={hud.localDashMaxCooldown}
              abilityCooldown={hud.localAbilityCooldown}
              abilityMaxCooldown={hud.localAbilityMaxCooldown}
              ultCharge={hud.localUltCharge}
              grenadeCooldown={hud.localGrenadeCooldown}
              grenadeMaxCooldown={hud.localGrenadeMaxCooldown}
              onMove={handleTouchMove}
              onAimVector={handleTouchAimVector}
              onFireChange={handleTouchFireChange}
              onTapShot={handleTouchTapShot}
              onDash={handleTouchDash}
              onAbility={handleTouchAbility}
              onUlt={handleTouchUlt}
              onReload={handleTouchReload}
              onGrenade={handleTouchGrenade}
              onSwapWeapon={handleTouchSwapWeapon}
            />
          )}
        </>
      )}

      {/* Match Victory / Defeat Overlay */}
      {phase === 'GAME_OVER' && !hud.replaying && (
        <Suspense fallback={null}>
          <VictoryScreen
            hud={hud}
            rotated={isPortrait}
            rewards={lastRewards}
            onPlayAgain={handlePlayAgain}
            onWatchReplay={() => engineRef.current?.startReplay()}
            onBackToLobby={handleLeave}
          />
        </Suspense>
      )}

      {/* Kill Cam Replay Controls when replaying from VictoryScreen */}
      {phase === 'GAME_OVER' && hud.replaying && (
        <div
          className="pointer-events-auto fixed left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-950/92 px-4 py-2 ring-1 ring-cyan-400/60 backdrop-blur-md"
          style={{ bottom: 'calc(18px + var(--safe-bottom, 0px))' }}
          data-ui-control="true"
        >
          <span className="flex items-center gap-1.5 text-xs font-extrabold tracking-widest text-cyan-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            KILL CAM REPLAY
          </span>
          <button
            type="button"
            onClick={() => engineRef.current?.stopReplay()}
            className="flex h-7 items-center rounded-full bg-slate-800 px-3 text-[11px] font-bold text-white hover:bg-slate-700 active:scale-95"
          >
            Exit
          </button>
        </div>
      )}
      {/* Settings Modal (accessible from Lobby and in-match HUD) */}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            settings={settings}
            onChange={handleSettingsChange}
            onReplayTutorial={handleReplayTutorial}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {/* Subtle Offline Banner (solo modes remain playable via Service Worker cache) */}
      {!isOnline && (
        <div
          className="pointer-events-none fixed left-3 z-50 flex items-center gap-1.5 rounded-lg bg-amber-500/95 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow-lg"
          style={{ bottom: 'calc(12px + var(--safe-bottom, 0px))' }}
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-slate-950" />
          Offline · Solo modes ready
        </div>
      )}

      {/* Non-blocking App Update Ready banner (shown outside active matches) */}
      {updateWorker && phase !== 'PLAYING' && (
        <div
          className="pointer-events-auto fixed right-3 z-50 flex items-center gap-2 rounded-xl bg-slate-900/95 px-3 py-2 text-xs font-bold text-cyan-200 ring-1 ring-cyan-400/55 shadow-lg backdrop-blur-md"
          style={{ bottom: 'calc(12px + var(--safe-bottom, 0px))' }}
        >
          <span>Update ready</span>
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="rounded-lg bg-cyan-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-300 active:scale-95"
          >
            Reload
          </button>
        </div>
      )}
    </div>
  );
}
