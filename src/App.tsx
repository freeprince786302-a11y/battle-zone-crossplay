import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LobbyScreen } from './components/LobbyScreen';
import { TouchControls } from './components/TouchControls';
import { VictoryScreen } from './components/VictoryScreen';
import { gameAudio } from './game/audio';
import { BASE_WEAPON_ORDER, DASH_COOLDOWN, GRENADE_COOLDOWN, WEAPONS } from './game/constants';
import { GameEngine } from './game/engine';
import { useIsPortrait } from './game/viewport';
import {
  GamePhase,
  GraphicsQuality,
  HeroId,
  HudSnapshot,
  LobbyMember,
  MapId,
  NetworkRole,
  PerkId,
} from './game/types';

const QUALITY_ORDER: GraphicsQuality[] = ['low', 'medium', 'high'];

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
  localId: 'local',
  roomCode: '',
  role: 'none',
  winnerId: null,
  matchTime: 0,
  players: [],
  localWeapon: 'rifle',
  localUnlockedWeapons: [...BASE_WEAPON_ORDER],
  localMag: WEAPONS.rifle.magSize,
  localMagMax: WEAPONS.rifle.magSize,
  localReserve: WEAPONS.rifle.reserveMax,
  localReloading: false,
  localReloadProgress: 0,
  localDashCooldown: 0,
  localDashMaxCooldown: DASH_COOLDOWN,
  localGrenadeCooldown: 0,
  localGrenadeMaxCooldown: GRENADE_COOLDOWN,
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
      const saved = localStorage.getItem('bzm_hero_id');
      if (saved === 'commando' || saved === 'cyborg' || saved === 'shadow' || saved === 'medic') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'commando';
  });
  const [selectedMap, setSelectedMap] = useState<MapId>(() => {
    try {
      const saved = localStorage.getItem('bzm_map_id');
      if (saved === 'neon' || saved === 'lava' || saved === 'space') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'neon';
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
        setPhase(snap.phase);
      },
      onLobbyUpdate: (nextMembers, nextPhase, nextCode, nextRole, nextMapId) => {
        setMembers(nextMembers);
        setPhase(nextPhase);
        setRoomCode(nextCode);
        setRole(nextRole);
        setSelectedMap(nextMapId);
      },
      onConnectionStatus: (status, err) => {
        setConnectionStatus(status);
        setConnectionError(err || null);
      },
    });
    engineRef.current = engine;
    engine.setGraphicsQuality(graphicsQuality);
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

  const handleToggleMute = () => {
    gameAudio.unlock();
    setMuted(gameAudio.toggleMute());
  };

  const handleCreateRoom = () => {
    setConnectionError(null);
    engineRef.current?.createRoom(playerName, selectedHero, selectedMap);
  };

  const handleJoinRoom = (code: string) => {
    setConnectionError(null);
    engineRef.current?.joinRoom(code, playerName, selectedHero);
  };

  const handlePractice = () => {
    setConnectionError(null);
    engineRef.current?.startPracticeMatch(playerName, selectedHero, selectedMap);
  };

  const handleStartMatch = () => {
    engineRef.current?.startHostMatch();
  };

  const handlePlayAgain = () => {
    engineRef.current?.playAgain();
  };

  const handleSelectPerk = (perk: PerkId) => {
    engineRef.current?.selectPerk(perk);
  };

  const handleLeave = () => {
    setConnectionError(null);
    setConnectionStatus('idle');
    engineRef.current?.leaveToLobby();
  };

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
            members={members}
            playerName={playerName}
            selectedHero={selectedHero}
            selectedMap={selectedMap}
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
            onNameChange={handleNameChange}
            onHeroSelect={handleHeroSelect}
            onMapSelect={handleMapSelect}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onStartMatch={handleStartMatch}
            onPractice={handlePractice}
            onLeaveRoom={handleLeave}
          />
        </div>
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
            onCycleQuality={handleCycleQuality}
            onToggleTouchHud={handleToggleTouchHud}
            onToggleMute={handleToggleMute}
            onLeave={handleLeave}
            onSelectPerk={handleSelectPerk}
            onEmote={(emote) => engineRef.current?.triggerEmote(emote)}
          />
          {showTouchHud && (
            <TouchControls
              rotated={isPortrait}
              weapon={hud.localWeapon}
              unlockedWeapons={hud.localUnlockedWeapons}
              mag={hud.localMag}
              magMax={hud.localMagMax}
              reserve={hud.localReserve}
              reloading={hud.localReloading}
              reloadProgress={hud.localReloadProgress}
              dashCooldown={hud.localDashCooldown}
              dashMaxCooldown={hud.localDashMaxCooldown}
              grenadeCooldown={hud.localGrenadeCooldown}
              grenadeMaxCooldown={hud.localGrenadeMaxCooldown}
              onMove={(dx, dy) => engineRef.current?.setTouchMove(dx, dy)}
              onAimVector={(active, dx, dy) =>
                engineRef.current?.setTouchAimVector(active, dx, dy)
              }
              onFireChange={(firing) => engineRef.current?.setTouchFiring(firing)}
              onTapShot={() => engineRef.current?.triggerTapShot()}
              onDash={() => engineRef.current?.triggerDash()}
              onReload={() => engineRef.current?.triggerReload()}
              onGrenade={() => engineRef.current?.triggerGrenade()}
              onSwapWeapon={() => engineRef.current?.swapWeapon()}
            />
          )}
        </>
      )}

      {/* Match Victory / Defeat Overlay */}
      {phase === 'GAME_OVER' && (
        <VictoryScreen
          hud={hud}
          rotated={isPortrait}
          onPlayAgain={handlePlayAgain}
          onBackToLobby={handleLeave}
        />
      )}
    </div>
  );
}
