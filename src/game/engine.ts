import { gameAudio } from './audio';
import { haptic } from './haptics';
import { BULLET_TRAILS, HERO_SKINS } from './progression';
import { getLogicalRect, getLogicalViewport, toLogical } from './viewport';
import {
  ARENA_HEIGHT,
  ARENA_WALLS,
  ARENA_WIDTH,
  AUTO_AIM_HALF_ANGLE,
  AUTO_AIM_RANGE,
  BASE_PLAYER_SPEED,
  BASE_WEAPON_ORDER,
  BOT_DIFFICULTY_CONFIG,
  BOT_PERSONALITIES,
  CHAOS_EVENT_FIRST_DELAY,
  CHAOS_EVENT_INTERVAL,
  CRATE_RESPAWN_SECONDS,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  EMOTE_DURATION,
  EMOTE_MAP,
  GRENADE_COOLDOWN,
  GRENADE_DAMAGE,
  GRENADE_FUSE,
  GRENADE_SPEED,
  GRENADE_SPLASH,
  GUN_GAME_LADDER,
  HEALTH_PODS,
  HEAVY_PICKUP_RESPAWN_SECONDS,
  HEROES,
  KOTH_WAYPOINTS,
  KOTH_WIN_SCORE,
  MAX_PLAYERS,
  METEOR_STRIKE_DURATION,
  OVERDRIVE_DURATION,
  PERK_IDS,
  PERKS,
  PICKUP_RADIUS,
  PICKUP_RESPAWN_SECONDS,
  PLAYER_RADIUS,
  RESPAWN_SECONDS,
  SPAWN_POINTS,
  SPAWN_SHIELD_SECONDS,
  TDM_WIN_KILLS,
  WEAPONS,
  WIN_KILLS,
  createBoostPads,
  createInitialAmmo,
  createInitialCrates,
  createInitialKothZone,
  createInitialLavaPools,
  createInitialPickups,
  createInitialZone,
  createMovingWalls,
  createTeleporters,
  getLevelXpRequired,
  resolveMutator,
} from './constants';
import { NetworkManager } from './network';
import { ArenaRenderer, RenderState } from './renderer';
import {
  ActiveChaosEvent,
  ActiveMutatorId,
  AnnouncementBanner,
  AnnouncerType,
  BeamEffect,
  BoostPad,
  BotDifficulty,
  ChaosEventType,
  DangerZoneState,
  DeviceType,
  DirectionalDamage,
  EmoteType,
  FloatingText,
  GameEventMessage,
  GamePhase,
  GraphicsQuality,
  GrenadeEntity,
  HeroId,
  HudSnapshot,
  InputPayload,
  KillEffectId,
  KillFeedEntry,
  KothZoneState,
  LavaPool,
  LobbyMember,
  MapId,
  MatchAward,
  MatchMode,
  MeteorTelegraph,
  MovingWallState,
  MutatorId,
  NetMessage,
  NetworkRole,
  Particle,
  PerkId,
  Pickup,
  PickupType,
  PlayerState,
  Projectile,
  ReplayFrame,
  ShieldDome,
  SkinId,
  SupplyCrate,
  SupplyDropTelegraph,
  TeamId,
  TeleporterPad,
  TrailId,
  WeaponId,
  WorldSnapshot,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}

function circleIntersectsRect(
  cx: number,
  cy: number,
  cr: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < cr * cr;
}

const RESOLVE_SCRATCH = { x: 0, y: 0 };

function resolveCircleRect(
  cx: number,
  cy: number,
  cr: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { x: number; y: number } {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx;
  const dy = cy - ny;
  const distSq = dx * dx + dy * dy;
  if (distSq >= cr * cr) {
    RESOLVE_SCRATCH.x = cx;
    RESOLVE_SCRATCH.y = cy;
    return RESOLVE_SCRATCH;
  }
  if (distSq < 0.0001) {
    const left = cx - rx;
    const right = rx + rw - cx;
    const top = cy - ry;
    const bottom = ry + rh - cy;
    const m = Math.min(left, right, top, bottom);
    if (m === left) {
      RESOLVE_SCRATCH.x = rx - cr;
      RESOLVE_SCRATCH.y = cy;
    } else if (m === right) {
      RESOLVE_SCRATCH.x = rx + rw + cr;
      RESOLVE_SCRATCH.y = cy;
    } else if (m === top) {
      RESOLVE_SCRATCH.x = cx;
      RESOLVE_SCRATCH.y = ry - cr;
    } else {
      RESOLVE_SCRATCH.x = cx;
      RESOLVE_SCRATCH.y = ry + rh + cr;
    }
    return RESOLVE_SCRATCH;
  }
  const dist = Math.sqrt(distSq);
  const overlap = cr - dist;
  RESOLVE_SCRATCH.x = cx + (dx / dist) * overlap;
  RESOLVE_SCRATCH.y = cy + (dy / dist) * overlap;
  return RESOLVE_SCRATCH;
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  // Unrolled slab tests (zero allocations)
  for (let i = 0; i < 4; i++) {
    const p = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dy : dy;
    const q =
      i === 0 ? x1 - rx : i === 1 ? rx + rw - x1 : i === 2 ? y1 - ry : ry + rh - y1;
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return true;
}

function distPointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pickRandomPerks(owned: PerkId[], count = 3): PerkId[] {
  const pool = PERK_IDS.filter((id) => !owned.includes(id));
  const src = pool.length >= count ? pool : [...PERK_IDS];
  const shuffled = [...src].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export interface MatchResultSummary {
  won: boolean;
  kills: number;
  deaths: number;
  damageDealt: number;
  bestStreak: number;
  heroId: HeroId;
  mode: MatchMode;
  zombieWave: number;
  isRailgunKills: number;
  bossKills: number;
  abilitiesUsed: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLobbyUpdate: (
    members: LobbyMember[],
    phase: GamePhase,
    roomCode: string,
    role: NetworkRole,
    mapId: MapId,
    matchMode: MatchMode,
    mutator: MutatorId
  ) => void;
  onConnectionStatus: (status: string, error?: string) => void;
  onMatchEnd?: (summary: MatchResultSummary) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: ArenaRenderer;
  private net: NetworkManager;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private time = 0;
  private tick = 0;
  private matchTime = 0;
  private hudEmitAccum = 0;
  private snapshotAccum = 0;
  private inputSendAccum = 0;
  private zoneDamageAccum = 0;
  private survivalXpAccum = 0;
  private lavaTickAccum = 0;
  private seq = 0;

  public phase: GamePhase = 'LOBBY';
  public role: NetworkRole = 'none';
  public roomCode = '';
  public localId = 'local';
  public winnerId: string | null = null;
  public winnerTeam: TeamId | null = null;
  public mapId: MapId = 'neon';
  public matchMode: MatchMode = 'ffa';
  public mutatorSetting: MutatorId = 'none';
  public activeMutator: ActiveMutatorId = 'none';
  public botDifficulty: BotDifficulty = 'normal';

  private localName = 'Soldier';
  private localHeroId: HeroId = 'commando';
  private localSkinId: SkinId = 'default';
  private localTrailId: TrailId = 'default';
  private localKillEffectId: KillEffectId = 'default';
  private localDevice: DeviceType =
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches)
      ? 'mob'
      : 'pc';

  private lobbyMembers: LobbyMember[] = [];
  private players = new Map<string, PlayerState>();
  private fireCooldowns = new Map<string, number>();
  private reloadTimers = new Map<string, number>();
  private remoteInputs = new Map<string, InputPayload>();
  private remoteInputTimes = new Map<string, number>();

  private projectiles: Projectile[] = [];
  private grenades: GrenadeEntity[] = [];
  private beams: BeamEffect[] = [];
  private pickups: Pickup[] = createInitialPickups();
  private crates: SupplyCrate[] = createInitialCrates();
  private lavaPools: LavaPool[] = [];
  private boostPads: BoostPad[] = [];
  private teleporters: TeleporterPad[] = [];
  private movingWalls: MovingWallState[] = [];
  private domes: ShieldDome[] = [];
  private kothZone: KothZoneState | null = null;
  private kothIdx = 0;
  private kothScoreAccum = 0;
  private teamKills: [number, number] = [0, 0];
  private zombieWave = 1;
  private zombieSpawnQueue = 0;
  private zombieSpawnTimer = 0;
  private zombieWaveDelay = 0;
  private meteors: MeteorTelegraph[] = [];
  private supplyDrops: SupplyDropTelegraph[] = [];
  private activeChaos: ActiveChaosEvent | null = null;
  private nextChaosTimer = CHAOS_EVENT_FIRST_DELAY;
  private meteorSpawnAccum = 0;
  private lastChaosType: ChaosEventType | null = null;

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private killFeed: KillFeedEntry[] = [];
  private zone: DangerZoneState = createInitialZone();
  private firstBloodClaimed = false;
  private announcement: AnnouncementBanner | null = null;

  // Juice & Replay
  private cameraX = ARENA_WIDTH / 2;
  private cameraY = ARENA_HEIGHT / 2;
  private shakeMag = 0;
  private shakeScale = 1;
  private damageFlash = 0;
  private hitMarkerTimer = 0;
  private hitMarkerKill = false;
  private hitStopTimer = 0;
  private slowMoTimer = 0;
  private pendingWinnerId: string | null = null;
  private pendingWinnerTeam: TeamId | null = null;
  private dirDamage: DirectionalDamage[] = [];
  private autoAimTargetId: string | null = null;
  private replayBuffer: ReplayFrame[] = [];
  private replayRecordAccum = 0;
  private replaying = false;
  private replayIndex = 0;
  private replayTimer = 0;
  private matchAwards: MatchAward[] = [];
  private matchResultSent = false;
  private localRailgunKills = 0;
  private localBossKills = 0;
  private localAbilitiesUsed = 0;
  private musicIntensity = 0;

  // Input
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAimActive = false;
  private touchAimX = 0;
  private touchAimY = 0;
  private touchAimHoldTimer = 0;
  private touchFiring = false;
  private tapShotQueued = false;
  private dashQueued = false;
  private reloadQueued = false;
  private grenadeQueued = false;
  private abilityQueued = false;
  private ultQueued = false;

  private keys = new Set<string>();
  private mouseActive = false;
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private mouseDown = false;
  private lastAimAngle = 0;
  private localWeapon: WeaponId = 'rifle';

  private viewWidth = 844;
  private viewHeight = 390;
  private currentDpr = 1;
  private safeLeft = 0;
  private safeTop = 0;
  private zoom = 0.85;
  private quality: GraphicsQuality = 'medium';
  private paused = false;
  private projCounter = 0;
  private ftCounter = 0;
  private beamCounter = 0;
  private grenadeCounter = 0;
  private hazardCounter = 0;
  private lastSnapshotAt = 0;
  private snapshotStalled = false;
  private lastSentFiring = false;
  private safeAreaProbe: HTMLDivElement | null = null;
  private seenPlayersSet = new Set<string>();
  private pickupByIdCache = new Map<string, Pickup>();
  private skinColorCache: Record<string, string> | null = null;

  // Reusable hot-loop buffers to eliminate per-frame GC allocations
  private playerListCache: PlayerState[] = [];
  private localInputBuf: InputPayload = {
    moveX: 0,
    moveY: 0,
    aimAngle: 0,
    firing: false,
    dash: false,
    reload: false,
    throwGrenade: false,
    useAbility: false,
    useUlt: false,
    weapon: 'rifle',
    seq: 0,
  };
  private pausedInputBuf: InputPayload = {
    moveX: 0,
    moveY: 0,
    aimAngle: 0,
    firing: false,
    dash: false,
    reload: false,
    throwGrenade: false,
    useAbility: false,
    useUlt: false,
    weapon: 'rifle',
    seq: 0,
  };
  private emptyRemoteInputBuf: InputPayload = {
    moveX: 0,
    moveY: 0,
    aimAngle: 0,
    firing: false,
    dash: false,
    reload: false,
    throwGrenade: false,
    useAbility: false,
    useUlt: false,
    weapon: 'rifle',
    seq: 0,
  };
  private renderState: RenderState = {
    mapId: 'neon',
    matchMode: 'ffa',
    activeMutator: 'none',
    quality: 'medium',
    players: [],
    localId: 'local',
    projectiles: [],
    grenades: [],
    beams: [],
    pickups: [],
    crates: [],
    lavaPools: [],
    boostPads: [],
    teleporters: [],
    movingWalls: [],
    domes: [],
    kothZone: null,
    zombieWave: 1,
    meteors: [],
    supplyDrops: [],
    activeChaos: null,
    particles: [],
    floatingTexts: [],
    zone: this.zone,
    time: 0,
    cameraX: ARENA_WIDTH / 2,
    cameraY: ARENA_HEIGHT / 2,
    zoom: 0.85,
    shakeX: 0,
    shakeY: 0,
    autoAimTargetId: null,
    damageFlash: 0,
    outsideZone: false,
    hitMarkerTimer: 0,
    hitMarkerKill: false,
    dirDamage: [],
    safeLeft: 0,
    safeTop: 0,
    replaying: false,
  };

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not acquire 2D canvas context');
    this.ctx = context;
    this.callbacks = callbacks;
    this.renderer = new ArenaRenderer();

    this.net = new NetworkManager({
      onStatus: (status, err) => this.callbacks.onConnectionStatus(status, err),
      onMessage: (from, msg) => this.handleNetMessage(from, msg),
      onPeerLeft: (peerId) => this.handlePeerLeft(peerId),
      onDisconnectedFromHost: () => {
        this.leaveToLobby();
        this.callbacks.onConnectionStatus('error', 'Host disconnected from the room.');
      },
      onHostReady: (code, peerId) => {
        this.role = 'host';
        this.roomCode = code;
        this.localId = peerId;
        this.phase = 'STAGING';
        this.lobbyMembers = [
          {
            id: peerId,
            name: this.localName,
            heroId: this.localHeroId,
            isHost: true,
            ready: true,
            deviceType: this.localDevice,
            team: 0,
            skinId: this.localSkinId,
            trailId: this.localTrailId,
            killEffectId: this.localKillEffectId,
          },
        ];
        this.callbacks.onConnectionStatus('ready');
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId,
          this.matchMode,
          this.mutatorSetting
        );
      },
      onGuestConnected: (code, peerId) => {
        this.role = 'guest';
        this.roomCode = code;
        this.localId = peerId;
        this.lastSnapshotAt = performance.now();
        this.snapshotStalled = false;
        this.callbacks.onConnectionStatus('connected');
      },
    });

    this.resize();
    this.bindDesktopEvents();
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      if (typeof document !== 'undefined' && document.hidden) {
        this.rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindDesktopEvents();
    if (this.safeAreaProbe) {
      this.safeAreaProbe.remove();
      this.safeAreaProbe = null;
    }
    this.net.destroy();
    gameAudio.stopMusic();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    gameAudio.setLowPower(quality === 'low');
    const maxP = this.getMaxParticles();
    if (this.particles.length > maxP) {
      this.particles.length = maxP;
    }
    this.resize(true);
  }

  private getMaxParticles(): number {
    return this.quality === 'low' ? 45 : this.quality === 'medium' ? 100 : 180;
  }

  private computeTargetDpr(): number {
    const raw = window.devicePixelRatio || 1;
    if (this.quality === 'low') return 1;
    if (this.quality === 'medium') return Math.min(raw, this.localDevice === 'mob' ? 1.25 : 1.5);
    return Math.min(raw, 1.5);
  }

  public resize(force = false): void {
    const { width: rawW, height: rawH, rotated } = getLogicalViewport();
    const w = Math.max(320, Math.round(rawW));
    const h = Math.max(320, Math.round(rawH));
    const dpr = this.computeTargetDpr();
    if (!force && w === this.viewWidth && h === this.viewHeight && dpr === this.currentDpr) {
      return;
    }

    this.currentDpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewWidth = w;
    this.viewHeight = h;

    // Measure CSS safe-area insets mapped to logical (possibly rotated) axes using a cached probe
    if (typeof document !== 'undefined' && document.body) {
      if (!this.safeAreaProbe) {
        this.safeAreaProbe = document.createElement('div');
        this.safeAreaProbe.style.cssText =
          'position:fixed;left:env(safe-area-inset-left,0px);top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;width:0;height:0;';
        document.body.appendChild(this.safeAreaProbe);
      }
      const pRect = this.safeAreaProbe.getBoundingClientRect();
      const physSafeLeft = Math.max(0, Math.round(pRect.left));
      const physSafeTop = Math.max(0, Math.round(pRect.top));
      const physSafeRight = Math.max(0, Math.round(window.innerWidth - pRect.right));
      this.safeLeft = rotated ? physSafeTop : physSafeLeft;
      this.safeTop = rotated ? physSafeRight : physSafeTop;
    }

    // Dynamic cross-platform camera scaling across portrait-rotated, landscape phones, tablets & desktop
    if (w >= h) {
      const targetWorldW = w < 900 ? 1160 : w < 1200 ? 1260 : 1360;
      const targetWorldH = w < 900 ? 540 : w < 1200 ? 640 : 740;
      this.zoom = clamp(Math.min(w / targetWorldW, h / targetWorldH), 0.56, 1.06);
    } else {
      this.zoom = clamp(w / 560, 0.62, 0.88);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchAimActive = false;
      this.touchFiring = false;
      this.mouseDown = false;
      this.keys.clear();
    }
  }

  public setProfile(name: string, heroId: HeroId): void {
    this.localName = name.trim().slice(0, 14) || 'Soldier';
    this.localHeroId = heroId;
  }

  public setCosmetics(skinId: SkinId, trailId: TrailId, killEffectId: KillEffectId): void {
    this.localSkinId = skinId;
    this.localTrailId = trailId;
    this.localKillEffectId = killEffectId;
    const lp = this.players.get(this.localId);
    if (lp) {
      lp.skinId = skinId;
      lp.trailId = trailId;
      lp.killEffectId = killEffectId;
    }
  }

  public setBotDifficulty(diff: BotDifficulty): void {
    this.botDifficulty = diff;
  }

  public setShakeScale(scale: number): void {
    this.shakeScale = clamp(scale, 0, 1);
    if (this.shakeScale <= 0) this.shakeMag = 0;
  }

  public toggleReady(): void {
    const me = this.lobbyMembers.find((m) => m.id === this.localId);
    if (!me) return;
    const nextReady = !me.ready;
    if (this.role === 'host') {
      me.ready = nextReady;
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
        matchMode: this.matchMode,
        mutator: this.mutatorSetting,
      });
      this.callbacks.onLobbyUpdate(
        [...this.lobbyMembers],
        this.phase,
        this.roomCode,
        this.role,
        this.mapId,
        this.matchMode,
        this.mutatorSetting
      );
    } else if (this.role === 'guest') {
      me.ready = nextReady;
      this.net.sendToHost({ type: 'set_ready', ready: nextReady });
      this.callbacks.onLobbyUpdate(
        [...this.lobbyMembers],
        this.phase,
        this.roomCode,
        this.role,
        this.mapId,
        this.matchMode,
        this.mutatorSetting
      );
    }
  }

  public setMatchMode(mode: MatchMode): void {
    if (mode === 'zombie' && this.role === 'host') return;
    this.matchMode = mode;
    if (this.role === 'host') {
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
        matchMode: this.matchMode,
        mutator: this.mutatorSetting,
      });
    }
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
  }

  public setMutator(mutator: MutatorId): void {
    this.mutatorSetting = mutator;
    if (this.role === 'host') {
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
        matchMode: this.matchMode,
        mutator: this.mutatorSetting,
      });
    }
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
  }

  public setMap(mapId: MapId): void {
    this.mapId = mapId;
    this.lavaPools = createInitialLavaPools(mapId);
    this.boostPads = createBoostPads(mapId);
    this.teleporters = createTeleporters(mapId);
    this.movingWalls = createMovingWalls(mapId);
    if (this.role === 'host') {
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
        matchMode: this.matchMode,
        mutator: this.mutatorSetting,
      });
    }
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
  }

  public async createRoom(
    name: string,
    heroId: HeroId,
    mapId: MapId,
    matchMode?: MatchMode,
    mutator?: MutatorId
  ): Promise<boolean> {
    gameAudio.unlock();
    this.setProfile(name, heroId);
    this.mapId = mapId;
    if (matchMode && matchMode !== 'zombie') this.matchMode = matchMode;
    if (mutator) this.mutatorSetting = mutator;
    return this.net.createRoom();
  }

  public async joinRoom(code: string, name: string, heroId: HeroId): Promise<boolean> {
    gameAudio.unlock();
    this.setProfile(name, heroId);
    return this.net.joinRoom(
      code,
      this.localName,
      this.localHeroId,
      this.localDevice,
      this.localSkinId,
      this.localTrailId,
      this.localKillEffectId
    );
  }

  public startPracticeMatch(
    name: string,
    heroId: HeroId,
    mapId: MapId,
    matchMode: MatchMode = this.matchMode,
    mutator: MutatorId = this.mutatorSetting,
    difficulty: BotDifficulty = this.botDifficulty
  ): void {
    gameAudio.unlock();
    gameAudio.startMusic();
    gameAudio.setMusicIntensity(0);
    this.net.destroy();
    this.setProfile(name, heroId);
    this.mapId = mapId;
    this.matchMode = matchMode;
    this.mutatorSetting = mutator;
    this.botDifficulty = difficulty;
    this.role = 'practice';
    this.roomCode = matchMode === 'zombie' ? 'ZOMB' : 'BOTS';
    this.localId = 'player-local';
    this.lobbyMembers = [
      {
        id: this.localId,
        name: this.localName,
        heroId: this.localHeroId,
        isHost: true,
        deviceType: this.localDevice,
        team: 0,
        skinId: this.localSkinId,
        trailId: this.localTrailId,
        killEffectId: this.localKillEffectId,
      },
    ];
    this.initMatchState(true);
    this.phase = 'PLAYING';
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
    this.emitHud();
  }

  public startHostMatch(): void {
    if (this.role !== 'host') return;
    gameAudio.unlock();
    gameAudio.startMusic();
    gameAudio.setMusicIntensity(0);
    this.initMatchState(false);
    this.phase = 'PLAYING';
    this.net.broadcast({
      type: 'start_match',
      mapId: this.mapId,
      matchMode: this.matchMode,
      mutator: this.activeMutator,
    });
    this.net.broadcast({ type: 'event', event: { kind: 'match_start' } });
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
    this.emitHud();
  }

  public playAgain(): void {
    gameAudio.unlock();
    this.replaying = false;
    gameAudio.setMusicIntensity(0);
    if (this.role === 'practice') {
      this.initMatchState(true);
      this.phase = 'PLAYING';
      this.emitHud();
      return;
    }
    if (this.role === 'host') {
      this.initMatchState(false);
      this.phase = 'PLAYING';
      this.net.broadcast({
        type: 'rematch',
        mapId: this.mapId,
        matchMode: this.matchMode,
        mutator: this.activeMutator,
      });
      this.emitHud();
    }
  }

  public startReplay(): void {
    if (this.replayBuffer.length < 4) return;
    this.replaying = true;
    this.replayIndex = 0;
    this.replayTimer = 0;
    this.emitHud();
  }

  public stopReplay(): void {
    this.replaying = false;
    this.emitHud();
  }

  public leaveToLobby(): void {
    this.net.destroy();
    gameAudio.stopMusic();
    gameAudio.setMusicIntensity(0);
    this.role = 'none';
    this.roomCode = '';
    this.phase = 'LOBBY';
    this.winnerId = null;
    this.winnerTeam = null;
    this.pendingWinnerId = null;
    this.pendingWinnerTeam = null;
    this.slowMoTimer = 0;
    this.hitStopTimer = 0;
    this.replaying = false;
    this.replayBuffer = [];
    this.lobbyMembers = [];
    this.players.clear();
    this.projectiles = [];
    this.grenades = [];
    this.beams = [];
    this.domes = [];
    this.meteors = [];
    this.supplyDrops = [];
    this.activeChaos = null;
    this.kothZone = null;
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.announcement = null;
    this.dirDamage = [];
    this.zone = createInitialZone();
    this.lastSnapshotAt = 0;
    this.snapshotStalled = false;
    this.fireCooldowns.clear();
    this.reloadTimers.clear();
    this.remoteInputs.clear();
    this.remoteInputTimes.clear();
    this.clearTransientInputs();
    this.callbacks.onLobbyUpdate(
      [],
      'LOBBY',
      '',
      'none',
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
    this.emitHud();
  }

  // --- Controls ---
  public setTouchMove(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      this.touchMoveX = dx / len;
      this.touchMoveY = dy / len;
    } else {
      this.touchMoveX = dx;
      this.touchMoveY = dy;
    }
  }

  public setTouchAim(active: boolean, dx: number, dy: number, firing: boolean): void {
    this.touchAimActive = active;
    this.touchAimX = dx;
    this.touchAimY = dy;
    this.touchFiring = firing;
    if (active) {
      this.mouseActive = false;
      this.touchAimHoldTimer = 2.4;
      if (Math.hypot(dx, dy) > 0.16) this.lastAimAngle = Math.atan2(dy, dx);
    }
  }

  public setTouchAimVector(active: boolean, dx: number, dy: number): void {
    this.touchAimActive = active;
    this.touchAimX = dx;
    this.touchAimY = dy;
    if (active) {
      this.mouseActive = false;
      this.touchAimHoldTimer = 2.4;
      if (Math.hypot(dx, dy) > 0.12) {
        this.lastAimAngle = Math.atan2(dy, dx);
      }
    }
  }

  public setTouchFiring(firing: boolean): void {
    if (firing) {
      gameAudio.unlock();
      this.mouseActive = false;
      this.touchAimHoldTimer = Math.max(this.touchAimHoldTimer, 1.2);
    }
    this.touchFiring = firing;
  }

  public triggerTapShot(): void {
    gameAudio.unlock();
    this.tapShotQueued = true;
  }

  public triggerDash(): void {
    gameAudio.unlock();
    this.dashQueued = true;
  }

  public triggerReload(): void {
    gameAudio.unlock();
    this.reloadQueued = true;
  }

  public triggerGrenade(): void {
    gameAudio.unlock();
    this.grenadeQueued = true;
  }

  public triggerAbility(): void {
    gameAudio.unlock();
    this.abilityQueued = true;
  }

  public triggerUlt(): void {
    gameAudio.unlock();
    this.ultQueued = true;
  }

  public triggerEmote(emote: EmoteType): void {
    gameAudio.unlock();
    if (this.phase !== 'PLAYING') return;
    if (this.role === 'guest') {
      this.net.sendToHost({ type: 'emote', emote });
    } else {
      const lp = this.players.get(this.localId);
      if (lp) {
        lp.activeEmote = { emote, timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.emitGameEvent({ kind: 'emote', targetId: lp.id, emote });
      }
    }
  }

  public selectPerk(perk: PerkId): void {
    gameAudio.unlock();
    if (this.phase !== 'PLAYING') return;
    if (this.role === 'guest') {
      this.net.sendToHost({ type: 'select_perk', perk });
    } else {
      const lp = this.players.get(this.localId);
      if (lp) {
        this.applyPerkToPlayer(lp, perk);
        this.emitHud();
      }
    }
  }

  private applyPerkToPlayer(p: PlayerState, perk: PerkId): void {
    if (!p.pendingPerkChoices.includes(perk)) return;
    p.pendingPerkChoices = [];
    if (!p.perks.includes(perk)) p.perks.push(perk);
    if (perk === 'mega_shield') {
      p.maxShield += 40;
      p.shield = p.maxShield;
    }
    if (p.id === this.localId) {
      gameAudio.playPickup('shield');
      this.floatingTexts.push({
        id: `ft-${++this.ftCounter}`,
        x: p.x,
        y: p.y - 44,
        vy: -52,
        text: `${PERKS[perk].name.toUpperCase()}!`,
        color: PERKS[perk].color,
        scale: 1.25,
        life: 1.15,
        maxLife: 1.15,
      });
    }
  }

  public swapWeapon(dir: 1 | -1 = 1): void {
    if (this.matchMode === 'gun_game') return;
    gameAudio.unlock();
    const lp = this.players.get(this.localId);
    const list = lp?.unlockedWeapons?.length ? lp.unlockedWeapons : BASE_WEAPON_ORDER;
    if (list.length <= 1) return;
    const idx = list.indexOf(this.localWeapon);
    const nextIdx = (idx + dir + list.length) % list.length;
    this.localWeapon = list[nextIdx];
    if (lp && (this.role === 'host' || this.role === 'practice')) {
      lp.weapon = this.localWeapon;
      lp.reloading = false;
      lp.reloadProgress = 0;
      this.reloadTimers.delete(lp.id);
    }
    this.emitHud();
  }

  public selectWeapon(weapon: WeaponId): void {
    const lp = this.players.get(this.localId);
    const list = lp?.unlockedWeapons?.length ? lp.unlockedWeapons : BASE_WEAPON_ORDER;
    if (!list.includes(weapon) || this.localWeapon === weapon) return;
    gameAudio.unlock();
    this.localWeapon = weapon;
    if (lp && (this.role === 'host' || this.role === 'practice')) {
      lp.weapon = weapon;
      lp.reloading = false;
      lp.reloadProgress = 0;
      this.reloadTimers.delete(lp.id);
    }
    this.emitHud();
  }

  // --- Desktop Controls ---
  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const code = e.code;
    this.keys.add(code);
    if (this.phase !== 'PLAYING') return;
    if (code === 'Space') {
      e.preventDefault();
      this.triggerDash();
    } else if (code === 'KeyR') {
      this.triggerReload();
    } else if (code === 'KeyG') {
      this.triggerGrenade();
    } else if (code === 'KeyE') {
      this.triggerAbility();
    } else if (code === 'KeyF') {
      this.triggerUlt();
    } else if (code === 'KeyQ') {
      if (this.matchMode !== 'gun_game') this.swapWeapon();
    } else if (code === 'Digit1') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('rifle');
    } else if (code === 'Digit2') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('shotgun');
    } else if (code === 'Digit3') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('flamethrower');
    } else if (code === 'Digit4') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('plasma');
    } else if (code === 'Digit5') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('lightning');
    } else if (code === 'Digit6') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('rocket');
    } else if (code === 'Digit7') {
      if (this.matchMode !== 'gun_game') this.selectWeapon('railgun');
    } else if (code === 'KeyZ' || code === 'KeyX' || code === 'KeyC') {
      const lp = this.players.get(this.localId);
      const idx = code === 'KeyZ' ? 0 : code === 'KeyX' ? 1 : 2;
      if (lp && lp.pendingPerkChoices[idx]) {
        this.selectPerk(lp.pendingPerkChoices[idx]);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    const p = toLogical(e.clientX, e.clientY);
    const rect = getLogicalRect(this.canvas);
    this.mouseScreenX = p.x - rect.left;
    this.mouseScreenY = p.y - rect.top;
    this.mouseActive = true;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || this.phase !== 'PLAYING') return;
    if ((e.target as HTMLElement)?.closest('[data-ui-control="true"]')) return;
    gameAudio.unlock();
    this.mouseDown = true;
  };

  private onMouseUp = () => {
    this.mouseDown = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase === 'PLAYING' && this.matchMode !== 'gun_game' && Math.abs(e.deltaY) > 1) {
      this.swapWeapon(e.deltaY > 0 ? 1 : -1);
    }
  };

  private clearTransientInputs(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAimActive = false;
    this.touchFiring = false;
    this.tapShotQueued = false;
    this.dashQueued = false;
    this.reloadQueued = false;
    this.grenadeQueued = false;
    this.abilityQueued = false;
    this.ultQueued = false;
  }

  private onFocusLost = () => {
    this.clearTransientInputs();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearTransientInputs();
    }
  };

  private bindDesktopEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onFocusLost);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindDesktopEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onFocusLost);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  // --- Match Initialization ---
  private createPlayerState(member: LobbyMember, spawnIdx: number, isBot = false): PlayerState {
    const hero = HEROES[member.heroId];
    const sp = SPAWN_POINTS[spawnIdx % SPAWN_POINTS.length];
    const diffCfg = isBot ? BOT_DIFFICULTY_CONFIG[this.botDifficulty] : null;
    const maxHp = Math.round(hero.maxHp * (diffCfg ? diffCfg.hpMult : 1));
    const team: TeamId =
      this.matchMode === 'tdm'
        ? member.team ?? ((spawnIdx % 2) as TeamId)
        : this.matchMode === 'zombie'
          ? 0
          : ((spawnIdx % 2) as TeamId);
    const startWeapon: WeaponId = this.matchMode === 'gun_game' ? GUN_GAME_LADDER[0] : 'rifle';
    const unlocked: WeaponId[] =
      this.matchMode === 'gun_game' ? [startWeapon] : [...BASE_WEAPON_ORDER];
    return {
      id: member.id,
      name: member.name,
      heroId: member.heroId,
      isHost: member.isHost,
      isBot,
      botPersonality: isBot ? BOT_PERSONALITIES[spawnIdx % BOT_PERSONALITIES.length] : undefined,
      deviceType: isBot ? undefined : member.deviceType || 'pc',
      team,
      skinId: member.skinId || 'default',
      trailId: member.trailId || 'default',
      killEffectId: member.killEffectId || 'default',
      x: sp.x,
      y: sp.y,
      vx: 0,
      vy: 0,
      aimAngle: Math.atan2(ARENA_HEIGHT / 2 - sp.y, ARENA_WIDTH / 2 - sp.x),
      hp: maxHp,
      maxHp,
      shield: hero.maxShield * 0.5,
      maxShield: hero.maxShield,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      kothScore: 0,
      gunGameTier: 0,
      xp: 0,
      nextLevelXp: getLevelXpRequired(1),
      level: 1,
      perks: [],
      pendingPerkChoices: [],
      alive: true,
      eliminatedPermanent: false,
      respawnTimer: 0,
      spawnShieldTimer: SPAWN_SHIELD_SECONDS,
      weapon: startWeapon,
      unlockedWeapons: unlocked,
      ammo: createInitialAmmo(),
      reloading: false,
      reloadProgress: 0,
      dashCooldown: 0,
      dashActiveTimer: 0,
      dashAngle: 0,
      abilityCooldown: 0,
      abilityMaxCooldown: hero.abilityCooldown,
      ultCharge: 0,
      cloakTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      slowTimer: 0,
      stimTimer: 0,
      comebackActive: false,
      teleportCooldown: 0,
      boostTimer: 0,
      boostVx: 0,
      boostVy: 0,
      grenadeCooldown: 0,
      walkPhase: 0,
      muzzleFlashTimer: 0,
      hitFlashTimer: 0,
      healingInPod: false,
      outsideZone: false,
      activeEmote: null,
      killStreak: 0,
      bestStreak: 0,
      survivalTime: 0,
      recentKills: [],
      botStrafeDir: Math.random() < 0.5 ? -1 : 1,
      botDecisionTimer: 0.4,
      botFireTimer: 0.3,
      botCoverTimer: 0,
      botGrenadeTimer: 4 + Math.random() * 5,
      botAbilityTimer: 3 + Math.random() * 4,
    };
  }

  private spawnZombie(kind: 'walker' | 'sprinter' | 'brute' | 'spitter' | 'boss'): void {
    const edge = Math.floor(Math.random() * 4);
    const x =
      edge === 0 ? 48 : edge === 1 ? ARENA_WIDTH - 48 : 100 + Math.random() * (ARENA_WIDTH - 200);
    const y =
      edge === 2 ? 48 : edge === 3 ? ARENA_HEIGHT - 48 : 100 + Math.random() * (ARENA_HEIGHT - 200);
    const scale = 1 + (this.zombieWave - 1) * 0.14;
    const hp =
      kind === 'boss'
        ? Math.round(520 * (1 + Math.max(0, this.zombieWave - 3) * 0.22))
        : Math.round(
            (kind === 'brute' ? 145 : kind === 'spitter' ? 54 : kind === 'sprinter' ? 42 : 68) * scale
          );
    const id = `zmb-${++this.hazardCounter}`;
    this.players.set(id, {
      id,
      name:
        kind === 'boss'
          ? 'CYBER TITAN'
          : kind === 'brute'
            ? 'BRUTE'
            : kind === 'spitter'
              ? 'SPITTER'
              : kind === 'sprinter'
                ? 'SPRINTER'
                : 'ZOMBIE',
      heroId: kind === 'boss' ? 'cyborg' : kind === 'brute' ? 'pyro' : kind === 'sprinter' ? 'volt' : 'shadow',
      isHost: false,
      isBot: true,
      isZombie: true,
      zombieKind: kind,
      team: 1,
      x,
      y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      kothScore: 0,
      gunGameTier: 0,
      xp: 0,
      nextLevelXp: 9999,
      level: this.zombieWave,
      perks: [],
      pendingPerkChoices: [],
      alive: true,
      respawnTimer: 0,
      spawnShieldTimer: 0,
      weapon: 'rifle',
      unlockedWeapons: ['rifle'],
      ammo: createInitialAmmo(),
      reloading: false,
      reloadProgress: 0,
      dashCooldown: 0,
      dashActiveTimer: 0,
      dashAngle: 0,
      abilityCooldown: kind === 'boss' ? 4.2 : 999,
      abilityMaxCooldown: kind === 'boss' ? 4.2 : 999,
      ultCharge: 0,
      cloakTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      slowTimer: 0,
      stimTimer: 0,
      comebackActive: false,
      teleportCooldown: 0,
      boostTimer: 0,
      boostVx: 0,
      boostVy: 0,
      grenadeCooldown: 999,
      walkPhase: Math.random() * 6,
      muzzleFlashTimer: 0,
      hitFlashTimer: 0,
      healingInPod: false,
      outsideZone: false,
      activeEmote: null,
      killStreak: 0,
      bestStreak: 0,
      survivalTime: 0,
      recentKills: [],
      botFireTimer: kind === 'boss' ? 1.8 : 1.0,
    });
    if (kind === 'boss') {
      this.spawnBurst(x, y, '#ef4444', 22, 260, 'fire');
      this.spawnBurst(x, y, '#84cc16', 14, 180, 'smoke');
      haptic([24, 32, 24]);
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'BOSS_INCOMING',
        title: 'BOSS: CYBER TITAN',
        subtitle: `WAVE ${this.zombieWave}`,
        color: '#ef4444',
      });
    } else {
      this.spawnBurst(x, y, '#84cc16', 8, 120, 'smoke');
    }
  }

  private initMatchState(addBots: boolean): void {
    this.players.clear();
    this.fireCooldowns.clear();
    this.reloadTimers.clear();
    this.remoteInputs.clear();
    this.remoteInputTimes.clear();
    this.projectiles = [];
    this.grenades = [];
    this.beams = [];
    this.domes = [];
    this.meteors = [];
    this.supplyDrops = [];
    this.activeChaos = null;
    this.activeMutator = resolveMutator(this.mutatorSetting);
    this.nextChaosTimer = this.matchMode === 'zombie' ? 999 : CHAOS_EVENT_FIRST_DELAY;
    this.meteorSpawnAccum = 0;
    this.lastChaosType = null;
    this.teamKills = [0, 0];
    this.kothIdx = 0;
    this.kothScoreAccum = 0;
    this.kothZone = this.matchMode === 'koth' ? createInitialKothZone() : null;
    this.zombieWave = 1;
    this.zombieSpawnQueue = this.matchMode === 'zombie' ? 5 : 0;
    this.zombieSpawnTimer = 0.8;
    this.zombieWaveDelay = 0;
    this.pickups = createInitialPickups();
    this.crates = createInitialCrates(this.mapId);
    this.lavaPools = createInitialLavaPools(this.mapId);
    this.boostPads = createBoostPads(this.mapId);
    this.teleporters = createTeleporters(this.mapId);
    this.movingWalls = createMovingWalls(this.mapId);
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.zone = createInitialZone(this.matchMode === 'last_stand');
    if (this.matchMode === 'zombie') this.zone.active = false;
    this.firstBloodClaimed = false;
    this.announcement = null;
    this.winnerId = null;
    this.winnerTeam = null;
    this.pendingWinnerId = null;
    this.pendingWinnerTeam = null;
    this.slowMoTimer = 0;
    this.hitStopTimer = 0;
    this.matchTime = 0;
    this.tick = 0;
    this.localWeapon = this.matchMode === 'gun_game' ? GUN_GAME_LADDER[0] : 'rifle';
    this.shakeMag = 0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.dirDamage = [];
    this.replayBuffer = [];
    this.replayRecordAccum = 0;
    this.replaying = false;
    this.matchAwards = [];
    this.matchResultSent = false;
    this.localRailgunKills = 0;
    this.localBossKills = 0;
    this.localAbilitiesUsed = 0;
    this.musicIntensity = 0;
    this.hudEmitAccum = 0;
    this.snapshotAccum = 0;
    this.autoAimTargetId = null;
    this.clearTransientInputs();

    this.lobbyMembers.forEach((m, i) => {
      const memberTeam: TeamId =
        this.matchMode === 'tdm' ? ((i % 2) as TeamId) : 0;
      const pm = { ...m, team: memberTeam };
      this.players.set(m.id, this.createPlayerState(pm, i, false));
    });

    if (addBots && this.matchMode !== 'zombie') {
      const botNames = ['Drone Alpha', 'Drone Bravo', 'Drone Nova'];
      const heroIds: HeroId[] = (
        ['commando', 'cyborg', 'shadow', 'medic', 'pyro', 'volt'] as HeroId[]
      ).filter((id) => id !== this.localHeroId);
      botNames.forEach((bName, i) => {
        const botId = `bot-${i + 1}`;
        const team: TeamId =
          this.matchMode === 'tdm' ? (((i + 1) % 2) as TeamId) : ((i % 2) as TeamId);
        this.players.set(
          botId,
          this.createPlayerState(
            {
              id: botId,
              name: bName,
              heroId: heroIds[i % heroIds.length],
              isHost: false,
              team,
            },
            i + 1,
            true
          )
        );
      });
    }

    const lp = this.players.get(this.localId);
    if (lp) {
      this.cameraX = lp.x;
      this.cameraY = lp.y;
    }
  }

  // --- Networking ---
  private handleNetMessage(fromPeerId: string, msg: NetMessage): void {
    if (this.role === 'host') {
      if (msg.type === 'hello') {
        if (this.lobbyMembers.length >= MAX_PLAYERS) {
          this.net.sendToPeer(fromPeerId, { type: 'room_full' });
          return;
        }
        const exists = this.lobbyMembers.find((m) => m.id === fromPeerId);
        if (!exists) {
          const cleanName = (msg.name || 'Player').trim().slice(0, 14) || 'Player';
          let assignedTeam: TeamId = (this.lobbyMembers.length % 2) as TeamId;
          if (this.phase === 'PLAYING' && this.matchMode === 'tdm') {
            let team0Count = 0;
            let team1Count = 0;
            for (const p of this.players.values()) {
              if (p.team === 0) team0Count++;
              else if (p.team === 1) team1Count++;
            }
            assignedTeam = team0Count <= team1Count ? 0 : 1;
          }
          const member: LobbyMember = {
            id: fromPeerId,
            name: cleanName,
            heroId: HEROES[msg.heroId] ? msg.heroId : 'commando',
            isHost: false,
            ready: false,
            deviceType: msg.deviceType === 'mob' ? 'mob' : 'pc',
            team: assignedTeam,
            skinId: msg.skinId || 'default',
            trailId: msg.trailId || 'default',
            killEffectId: msg.killEffectId || 'default',
          };
          this.lobbyMembers.push(member);
          if (this.phase === 'PLAYING') {
            this.players.set(
              fromPeerId,
              this.createPlayerState(member, this.lobbyMembers.length - 1, false)
            );
          }
        }
        this.net.sendToPeer(fromPeerId, {
          type: 'welcome',
          playerId: fromPeerId,
          roomCode: this.roomCode,
          lobby: [...this.lobbyMembers],
          phase: this.phase,
          mapId: this.mapId,
          matchMode: this.matchMode,
          mutator: this.mutatorSetting,
        });
        this.net.broadcast({
          type: 'lobby_update',
          lobby: [...this.lobbyMembers],
          phase: this.phase,
          mapId: this.mapId,
          matchMode: this.matchMode,
          mutator: this.mutatorSetting,
        });
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId,
          this.matchMode,
          this.mutatorSetting
        );
      } else if (msg.type === 'input') {
        const raw = msg.payload as Partial<InputPayload> | null | undefined;
        if (!raw || typeof raw !== 'object') return;
        const sender = this.players.get(fromPeerId);
        const prev = this.remoteInputs.get(fromPeerId);
        let moveX =
          typeof raw.moveX === 'number' && Number.isFinite(raw.moveX) ? raw.moveX : 0;
        let moveY =
          typeof raw.moveY === 'number' && Number.isFinite(raw.moveY) ? raw.moveY : 0;
        const mag = Math.hypot(moveX, moveY);
        if (mag > 1) {
          moveX /= mag;
          moveY /= mag;
        }
        const aimAngle =
          typeof raw.aimAngle === 'number' && Number.isFinite(raw.aimAngle)
            ? raw.aimAngle
            : sender
              ? sender.aimAngle
              : (prev?.aimAngle ?? 0);
        const weapon =
          typeof raw.weapon === 'string' &&
          Object.prototype.hasOwnProperty.call(WEAPONS, raw.weapon)
            ? (raw.weapon as WeaponId)
            : sender
              ? sender.weapon
              : 'rifle';
        const seq =
          typeof raw.seq === 'number' && Number.isFinite(raw.seq) ? raw.seq : (prev?.seq ?? 0);
        this.remoteInputs.set(fromPeerId, {
          moveX,
          moveY,
          aimAngle,
          firing: raw.firing === true,
          dash: raw.dash === true,
          reload: raw.reload === true,
          throwGrenade: raw.throwGrenade === true,
          useAbility: raw.useAbility === true,
          useUlt: raw.useUlt === true,
          weapon,
          seq,
        });
        this.remoteInputTimes.set(fromPeerId, performance.now());
      } else if (msg.type === 'emote') {
        if (
          typeof msg.emote !== 'string' ||
          !Object.prototype.hasOwnProperty.call(EMOTE_MAP, msg.emote)
        ) {
          return;
        }
        const sender = this.players.get(fromPeerId);
        if (sender) {
          sender.activeEmote = { emote: msg.emote, timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
          this.emitGameEvent({ kind: 'emote', targetId: fromPeerId, emote: msg.emote });
        }
      } else if (msg.type === 'set_ready') {
        const member = this.lobbyMembers.find((m) => m.id === fromPeerId);
        if (member) {
          member.ready = msg.ready === true;
          this.net.broadcast({
            type: 'lobby_update',
            lobby: [...this.lobbyMembers],
            phase: this.phase,
            mapId: this.mapId,
            matchMode: this.matchMode,
            mutator: this.mutatorSetting,
          });
          this.callbacks.onLobbyUpdate(
            [...this.lobbyMembers],
            this.phase,
            this.roomCode,
            this.role,
            this.mapId,
            this.matchMode,
            this.mutatorSetting
          );
        }
      } else if (msg.type === 'select_perk') {
        const sender = this.players.get(fromPeerId);
        if (sender) this.applyPerkToPlayer(sender, msg.perk);
      }
      return;
    }

    if (this.role === 'guest') {
      if (msg.type === 'welcome') {
        this.localId = msg.playerId;
        this.lobbyMembers = msg.lobby;
        this.mapId = msg.mapId;
        if (msg.matchMode) this.matchMode = msg.matchMode;
        if (msg.mutator) this.mutatorSetting = msg.mutator;
        this.lavaPools = createInitialLavaPools(msg.mapId);
        this.boostPads = createBoostPads(msg.mapId);
        this.teleporters = createTeleporters(msg.mapId);
        this.movingWalls = createMovingWalls(msg.mapId);
        this.phase = msg.phase === 'PLAYING' ? 'PLAYING' : 'STAGING';
        if (this.phase === 'PLAYING') gameAudio.startMusic();
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId,
          this.matchMode,
          this.mutatorSetting
        );
      } else if (msg.type === 'room_full') {
        this.leaveToLobby();
        this.callbacks.onConnectionStatus('error', 'This battle room is full (4/4 players).');
      } else if (msg.type === 'lobby_update') {
        const mapChanged = this.mapId !== msg.mapId;
        this.lobbyMembers = msg.lobby;
        this.mapId = msg.mapId;
        if (msg.matchMode) this.matchMode = msg.matchMode;
        if (msg.mutator) this.mutatorSetting = msg.mutator;
        if (mapChanged || this.lavaPools.length === 0) {
          this.lavaPools = createInitialLavaPools(msg.mapId);
          this.boostPads = createBoostPads(msg.mapId);
          this.teleporters = createTeleporters(msg.mapId);
          this.movingWalls = createMovingWalls(msg.mapId);
        }
        if (msg.phase === 'STAGING' && this.phase !== 'PLAYING') this.phase = 'STAGING';
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId,
          this.matchMode,
          this.mutatorSetting
        );
      } else if (msg.type === 'start_match' || msg.type === 'rematch') {
        gameAudio.unlock();
        gameAudio.startMusic();
        gameAudio.setMusicIntensity(0);
        this.mapId = msg.mapId;
        if (msg.matchMode) this.matchMode = msg.matchMode;
        if (msg.mutator) this.activeMutator = msg.mutator;
        this.lavaPools = createInitialLavaPools(msg.mapId);
        this.boostPads = createBoostPads(msg.mapId);
        this.teleporters = createTeleporters(msg.mapId);
        this.movingWalls = createMovingWalls(msg.mapId);
        this.crates = createInitialCrates(msg.mapId);
        this.fireCooldowns.clear();
        this.reloadTimers.clear();
        this.remoteInputs.clear();
        this.remoteInputTimes.clear();
        this.domes = [];
        this.projectiles = [];
        this.grenades = [];
        this.beams = [];
        this.meteors = [];
        this.supplyDrops = [];
        this.activeChaos = null;
        this.particles = [];
        this.floatingTexts = [];
        this.killFeed = [];
        this.announcement = null;
        this.dirDamage = [];
        this.replayBuffer = [];
        this.replayRecordAccum = 0;
        this.replaying = false;
        this.matchResultSent = false;
        this.localRailgunKills = 0;
        this.localBossKills = 0;
        this.localAbilitiesUsed = 0;
        this.matchTime = 0;
        this.hitMarkerTimer = 0;
        this.damageFlash = 0;
        this.shakeMag = 0;
        this.slowMoTimer = 0;
        this.hitStopTimer = 0;
        this.pendingWinnerId = null;
        this.pendingWinnerTeam = null;
        this.kothZone = this.matchMode === 'koth' ? createInitialKothZone() : null;
        this.teamKills = [0, 0];
        this.autoAimTargetId = null;
        this.lastSnapshotAt = performance.now();
        this.snapshotStalled = false;
        this.clearTransientInputs();
        this.zone = createInitialZone(this.matchMode === 'last_stand');
        if (this.matchMode === 'zombie') this.zone.active = false;
        this.winnerId = null;
        this.winnerTeam = null;
        this.localWeapon = this.matchMode === 'gun_game' ? GUN_GAME_LADDER[0] : 'rifle';
        this.phase = 'PLAYING';
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId,
          this.matchMode,
          this.mutatorSetting
        );
        this.emitHud();
      } else if (msg.type === 'snapshot') {
        this.applySnapshot(msg.data);
      } else if (msg.type === 'event') {
        this.handleGameEvent(msg.event);
      }
    }
  }

  private handlePeerLeft(peerId: string): void {
    this.lobbyMembers = this.lobbyMembers.filter((m) => m.id !== peerId);
    this.players.delete(peerId);
    this.remoteInputs.delete(peerId);
    this.remoteInputTimes.delete(peerId);
    this.fireCooldowns.delete(peerId);
    this.reloadTimers.delete(peerId);
    if (this.role === 'host') {
      if (this.phase === 'PLAYING' && this.matchMode === 'last_stand' && !this.pendingWinnerId && this.players.size > 0) {
        let aliveCount = 0;
        let lastAlive: PlayerState | null = null;
        this.players.forEach((p) => {
          if (p.alive && !p.isZombie) {
            aliveCount++;
            lastAlive = p;
          }
        });
        if (aliveCount <= 1 && lastAlive) {
          this.queueMatchWin((lastAlive as PlayerState).id, (lastAlive as PlayerState).team);
        }
      }
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
        matchMode: this.matchMode,
        mutator: this.mutatorSetting,
      });
    }
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId,
      this.matchMode,
      this.mutatorSetting
    );
  }

  private applySnapshot(snap: WorldSnapshot): void {
    this.lastSnapshotAt = performance.now();
    if (this.snapshotStalled) {
      this.snapshotStalled = false;
      this.callbacks.onConnectionStatus('connected');
    }

    const prevPhase = this.phase;
    const mapChanged = this.mapId !== snap.mapId;
    this.mapId = snap.mapId;
    if (mapChanged) {
      this.lavaPools = createInitialLavaPools(snap.mapId);
      this.boostPads = createBoostPads(snap.mapId);
      this.teleporters = createTeleporters(snap.mapId);
      this.movingWalls = createMovingWalls(snap.mapId);
      this.crates = createInitialCrates(snap.mapId);
    }

    this.phase = snap.phase;
    this.matchMode = snap.matchMode || this.matchMode;
    this.activeMutator = snap.mutator || 'none';
    this.winnerId = snap.winnerId;
    this.winnerTeam = snap.winnerTeam ?? null;
    this.teamKills = snap.teamKills ? [snap.teamKills[0], snap.teamKills[1]] : [0, 0];
    this.kothZone = snap.kothZone ? { ...snap.kothZone } : null;
    this.zombieWave = snap.zombieWave || 1;
    this.matchTime = snap.matchTime;
    this.zone = { ...snap.zone };
    this.activeChaos = snap.activeChaos ? { ...snap.activeChaos } : null;
    this.meteors = [...snap.meteors];
    this.supplyDrops = [...snap.supplyDrops];
    this.domes = snap.domes ? [...snap.domes] : [];

    for (const lpSnap of snap.lavaPools) {
      const pool = this.lavaPools.find((p) => p.id === lpSnap.id);
      if (pool) {
        pool.phase = lpSnap.phase;
        pool.timer = lpSnap.timer;
      }
    }
    if (snap.movingWalls) {
      for (const mwSnap of snap.movingWalls) {
        const mw = this.movingWalls.find((w) => w.id === mwSnap.id);
        if (mw) {
          mw.x = mwSnap.x;
          mw.y = mwSnap.y;
        }
      }
    }

    const seen = this.seenPlayersSet;
    seen.clear();
    for (const ps of snap.players) {
      seen.add(ps.id);
      let existing = this.players.get(ps.id);
      if (!existing) {
        existing = {
          id: ps.id,
          name: ps.name,
          heroId: ps.heroId,
          isHost: ps.isHost,
          isBot: ps.isBot,
          isZombie: ps.isZombie,
          deviceType: ps.deviceType,
          team: ps.team ?? 0,
          skinId: ps.skinId,
          trailId: ps.trailId,
          killEffectId: ps.killEffectId,
          x: ps.x,
          y: ps.y,
          vx: ps.vx,
          vy: ps.vy,
          aimAngle: ps.aimAngle,
          hp: ps.hp,
          maxHp: ps.maxHp,
          shield: ps.shield,
          maxShield: ps.maxShield,
          kills: ps.kills,
          deaths: ps.deaths,
          damageDealt: ps.damageDealt ?? 0,
          shotsFired: ps.shotsFired,
          shotsHit: ps.shotsHit,
          kothScore: ps.kothScore ?? 0,
          gunGameTier: ps.gunGameTier ?? 0,
          xp: ps.xp,
          nextLevelXp: ps.nextLevelXp,
          level: ps.level,
          perks: [...ps.perks],
          pendingPerkChoices: [...ps.pendingPerkChoices],
          alive: ps.alive,
          eliminatedPermanent: ps.eliminatedPermanent,
          respawnTimer: ps.respawnTimer,
          spawnShieldTimer: ps.spawnShieldTimer,
          weapon: ps.weapon,
          unlockedWeapons: [...ps.unlockedWeapons],
          ammo: { mag: { ...ps.mag }, reserve: { ...ps.reserve } },
          reloading: ps.reloading,
          reloadProgress: ps.reloadProgress,
          dashCooldown: ps.dashCooldown,
          dashActiveTimer: ps.dashActiveTimer,
          dashAngle: ps.aimAngle,
          abilityCooldown: ps.abilityCooldown ?? 0,
          abilityMaxCooldown: ps.abilityMaxCooldown ?? HEROES[ps.heroId].abilityCooldown,
          ultCharge: ps.ultCharge ?? 0,
          cloakTimer: ps.cloakTimer ?? 0,
          burnTimer: ps.burnTimer ?? 0,
          burnTickTimer: 0,
          slowTimer: ps.slowTimer ?? 0,
          stimTimer: ps.stimTimer ?? 0,
          comebackActive: !!ps.comebackActive,
          teleportCooldown: 0,
          boostTimer: 0,
          boostVx: 0,
          boostVy: 0,
          grenadeCooldown: ps.grenadeCooldown,
          walkPhase: 0,
          muzzleFlashTimer: 0,
          hitFlashTimer: ps.hitFlashTimer,
          healingInPod: ps.healingInPod,
          outsideZone: ps.outsideZone,
          activeEmote: ps.activeEmote || null,
          killStreak: ps.killStreak ?? 0,
          bestStreak: ps.bestStreak ?? 0,
          survivalTime: ps.survivalTime ?? 0,
          recentKills: [],
          targetX: ps.x,
          targetY: ps.y,
          targetAim: ps.aimAngle,
        };
        this.players.set(ps.id, existing);
      } else {
        existing.name = ps.name;
        existing.heroId = ps.heroId;
        existing.team = ps.team ?? existing.team;
        existing.skinId = ps.skinId;
        existing.trailId = ps.trailId;
        existing.killEffectId = ps.killEffectId;
        existing.targetX = ps.x;
        existing.targetY = ps.y;
        existing.targetAim = ps.aimAngle;
        existing.vx = ps.vx;
        existing.vy = ps.vy;
        existing.hp = ps.hp;
        existing.maxHp = ps.maxHp;
        existing.shield = ps.shield;
        existing.maxShield = ps.maxShield;
        existing.kills = ps.kills;
        existing.deaths = ps.deaths;
        existing.damageDealt = ps.damageDealt ?? 0;
        existing.shotsFired = ps.shotsFired;
        existing.shotsHit = ps.shotsHit;
        existing.kothScore = ps.kothScore ?? 0;
        existing.gunGameTier = ps.gunGameTier ?? 0;
        existing.xp = ps.xp;
        existing.nextLevelXp = ps.nextLevelXp;
        existing.level = ps.level;
        existing.perks = [...ps.perks];
        existing.pendingPerkChoices = [...ps.pendingPerkChoices];
        existing.alive = ps.alive;
        existing.eliminatedPermanent = ps.eliminatedPermanent;
        existing.respawnTimer = ps.respawnTimer;
        existing.spawnShieldTimer = ps.spawnShieldTimer;
        existing.weapon = ps.weapon;
        existing.unlockedWeapons = [...ps.unlockedWeapons];
        existing.ammo = { mag: { ...ps.mag }, reserve: { ...ps.reserve } };
        existing.reloading = ps.reloading;
        existing.reloadProgress = ps.reloadProgress;
        existing.dashCooldown = ps.dashCooldown;
        existing.dashActiveTimer = ps.dashActiveTimer;
        existing.abilityCooldown = ps.abilityCooldown ?? 0;
        existing.abilityMaxCooldown = ps.abilityMaxCooldown ?? HEROES[ps.heroId].abilityCooldown;
        existing.ultCharge = ps.ultCharge ?? 0;
        existing.cloakTimer = ps.cloakTimer ?? 0;
        existing.burnTimer = ps.burnTimer ?? 0;
        existing.slowTimer = ps.slowTimer ?? 0;
        existing.stimTimer = ps.stimTimer ?? 0;
        existing.comebackActive = !!ps.comebackActive;
        existing.grenadeCooldown = ps.grenadeCooldown;
        existing.hitFlashTimer = ps.hitFlashTimer;
        existing.healingInPod = ps.healingInPod;
        existing.outsideZone = ps.outsideZone;
        existing.killStreak = ps.killStreak ?? 0;
        existing.bestStreak = ps.bestStreak ?? 0;
        existing.survivalTime = ps.survivalTime ?? 0;
        if (ps.activeEmote) existing.activeEmote = ps.activeEmote;
      }
      if (ps.id === this.localId && this.matchMode === 'gun_game' && this.localWeapon !== ps.weapon) {
        this.localWeapon = ps.weapon;
      }
    }
    this.players.forEach((_, id) => {
      if (!seen.has(id)) this.players.delete(id);
    });

    this.projectiles = snap.projectiles.map((p) => ({
      ...p,
      prevX: p.x,
      prevY: p.y,
      damage: 0,
      knockback: 0,
    }));

    this.grenades = snap.grenades.map((g) => ({
      ...g,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 8,
      splashRadius: GRENADE_SPLASH,
      damage: GRENADE_DAMAGE,
      isBlackHole: g.isBlackHole,
    }));

    const pickupMap = this.pickupByIdCache;
    pickupMap.clear();
    for (let i = 0; i < this.pickups.length; i++) {
      pickupMap.set(this.pickups[i].id, this.pickups[i]);
    }
    this.pickups.length = 0;
    for (let i = 0; i < snap.pickups.length; i++) {
      const sp = snap.pickups[i];
      const existing = pickupMap.get(sp.id);
      if (existing) {
        existing.active = sp.active;
        existing.x = sp.x;
        existing.y = sp.y;
        this.pickups.push(existing);
      } else {
        this.pickups.push({
          id: sp.id,
          type: sp.type,
          x: sp.x,
          y: sp.y,
          active: sp.active,
          respawnTimer: 0,
          bobPhase: Math.random() * Math.PI * 2,
          isCrateDrop: true,
        });
      }
    }

    for (const sc of snap.crates) {
      const crate = this.crates.find((c) => c.id === sc.id);
      if (crate) {
        crate.hp = sc.hp;
        crate.hitFlash = sc.hitFlash;
      }
    }

    // Fallback if match_over event packet was dropped
    if (prevPhase === 'PLAYING' && snap.phase === 'GAME_OVER') {
      this.finalizeMatchOver(snap.winnerId, snap.winnerTeam ?? null);
    }
  }

  private emitGameEvent(event: GameEventMessage): void {
    this.handleGameEvent(event);
    if (this.role === 'host') this.net.broadcast({ type: 'event', event });
  }

  private handleGameEvent(ev: GameEventMessage): void {
    const lp = this.players.get(this.localId);
    const distToLocal =
      lp && ev.x !== undefined && ev.y !== undefined ? Math.hypot(lp.x - ev.x, lp.y - ev.y) : 0;
    const vol = clamp(1 - distToLocal / 980, 0.14, 1);

    if (
      ev.kind === 'shot' &&
      ev.weapon &&
      ev.weapon !== 'grenade' &&
      ev.weapon !== 'zone' &&
      ev.weapon !== 'lava' &&
      ev.weapon !== 'meteor' &&
      ev.weapon !== 'ability' &&
      ev.weapon !== 'burn'
    ) {
      gameAudio.playShot(ev.weapon, vol);
      if (ev.x !== undefined && ev.y !== undefined && ev.color) {
        this.spawnBurst(
          ev.x,
          ev.y,
          ev.color,
          ev.weapon === 'shotgun' || ev.weapon === 'rocket' ? 7 : ev.weapon === 'flamethrower' ? 2 : 3,
          ev.weapon === 'flamethrower' ? 110 : 190,
          ev.weapon === 'flamethrower' ? 'fire' : 'spark'
        );
      }
      if (ev.targetId) {
        const shooter = this.players.get(ev.targetId);
        if (shooter) shooter.muzzleFlashTimer = 0.075;
      }
    } else if (
      ev.kind === 'beam' &&
      ev.x !== undefined &&
      ev.y !== undefined &&
      ev.x2 !== undefined &&
      ev.y2 !== undefined
    ) {
      this.beams.push({
        id: `bm-${++this.beamCounter}`,
        x1: ev.x,
        y1: ev.y,
        x2: ev.x2,
        y2: ev.y2,
        color: ev.color || '#67e8f9',
        glow: ev.glow || '#06b6d4',
        life: ev.jagged ? 0.22 : 0.3,
        maxLife: ev.jagged ? 0.22 : 0.3,
        width: ev.jagged ? 5.5 : 7,
        jagged: ev.jagged,
      });
      this.spawnBurst(ev.x2, ev.y2, ev.color || '#67e8f9', 10, 220, 'electric');
      if (ev.targetId === this.localId) this.shakeMag = Math.max(this.shakeMag, ev.jagged ? 4 : 6.5);
    } else if (ev.kind === 'teleport' && ev.x !== undefined && ev.y !== undefined) {
      if (ev.targetId === this.localId || distToLocal < 460) gameAudio.playTeleport();
      this.spawnBurst(ev.x, ev.y, ev.color || '#ec4899', 14, 220, 'electric');
    } else if (ev.kind === 'ability' && ev.x !== undefined && ev.y !== undefined) {
      if (ev.targetId === this.localId || distToLocal < 520) gameAudio.playAbility();
      if (ev.targetId === this.localId) haptic([12, 20, 12]);
      this.spawnBurst(ev.x, ev.y, ev.color || '#38bdf8', 14, 200, 'electric');
    } else if (ev.kind === 'ult' && ev.x !== undefined && ev.y !== undefined) {
      gameAudio.playUltimate();
      if (ev.targetId === this.localId) haptic([25, 30, 35]);
      this.shakeMag = Math.max(this.shakeMag, 10);
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: 85,
        color: ev.color || '#facc15',
        alpha: 0.95,
        life: 0.45,
        maxLife: 0.45,
        drag: 1,
        kind: 'ring',
      });
      this.spawnBurst(ev.x, ev.y, ev.color || '#facc15', 22, 300, 'electric');
    } else if (ev.kind === 'boost' && ev.x !== undefined && ev.y !== undefined) {
      if (ev.targetId === this.localId || distToLocal < 460) gameAudio.playBoostPad();
      this.spawnBurst(ev.x, ev.y, '#a78bfa', 10, 200, 'spark');
    } else if (ev.kind === 'grenade_throw') {
      if (ev.targetId === this.localId || distToLocal < 500) gameAudio.playGrenadeThrow();
    } else if (ev.kind === 'grenade_bounce' && ev.x !== undefined && ev.y !== undefined) {
      gameAudio.playGrenadeBounce(vol * 0.7);
      this.spawnBurst(ev.x, ev.y, '#cbd5e1', 4, 110, 'spark');
    } else if (ev.kind === 'emote' && ev.targetId && ev.emote) {
      const p = this.players.get(ev.targetId);
      if (p) p.activeEmote = { emote: ev.emote, timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      gameAudio.playEmote();
    } else if (ev.kind === 'level_up' && ev.targetId === this.localId) {
      gameAudio.playAnnouncer('LEVEL_UP');
      if (lp) {
        this.spawnBurst(lp.x, lp.y, '#fbbf24', 18, 220, 'spark');
        this.floatingTexts.push({
          id: `ft-${++this.ftCounter}`,
          x: lp.x,
          y: lp.y - 46,
          vy: -48,
          text: `LEVEL ${ev.level}!`,
          color: '#fbbf24',
          scale: 1.35,
          life: 1.2,
          maxLife: 1.2,
        });
      }
    } else if (ev.kind === 'announcement' && ev.announcerType && ev.title) {
      this.announcement = {
        id: `ann-${Date.now()}-${Math.random()}`,
        type: ev.announcerType,
        title: ev.title,
        subtitle: ev.subtitle || '',
        color: ev.color || '#fbbf24',
        timestamp: this.time,
      };
      gameAudio.playAnnouncer(ev.announcerType);
      this.emitHud();
    } else if (ev.kind === 'zone_damage' && ev.victimId === this.localId) {
      gameAudio.maybePlayZoneZap();
      this.damageFlash = Math.max(this.damageFlash, 0.32);
      if (ev.x !== undefined && ev.y !== undefined) {
        this.spawnBurst(ev.x, ev.y, '#fb7185', 3, 95, 'electric');
      }
    } else if (ev.kind === 'hit' && ev.x !== undefined && ev.y !== undefined) {
      const dmg = ev.damage || 0;
      const isCrit = dmg >= 55;
      if (ev.damage) {
        this.floatingTexts.push({
          id: `ft-${++this.ftCounter}`,
          x: ev.x + (Math.random() - 0.5) * 14,
          y: ev.y - 24,
          vy: isCrit ? -72 : -58,
          text: isCrit ? `${ev.damage}!` : `${ev.damage}`,
          color: ev.isShield ? '#38bdf8' : isCrit ? '#fb923c' : '#fef08a',
          scale: isCrit ? 1.48 : dmg >= 30 ? 1.24 : 0.98,
          life: isCrit ? 0.85 : 0.72,
          maxLife: isCrit ? 0.85 : 0.72,
        });
      }
      this.spawnBurst(ev.x, ev.y, ev.isShield ? '#38bdf8' : isCrit ? '#fb923c' : '#fb7185', isCrit ? 9 : 6, isCrit ? 210 : 170, 'spark');
      if (ev.killerId === this.localId && ev.victimId !== this.localId) {
        gameAudio.playHit(false);
        haptic(dmg >= 45 ? 14 : 7);
        if (dmg >= 55) this.shakeMag = Math.max(this.shakeMag, 5.5);
        else if (dmg >= 25) this.shakeMag = Math.max(this.shakeMag, 2.5);
        this.hitMarkerTimer = isCrit ? 0.2 : 0.16;
        this.hitMarkerKill = false;
      }
      if (ev.victimId === this.localId) {
        this.damageFlash = Math.min(1, 0.45 + dmg * 0.012);
        this.shakeMag = Math.max(this.shakeMag, clamp(3 + dmg * 0.14, 4, 14));
        haptic(dmg >= 35 ? [14, 18, 12] : 10);
        if (ev.fromX !== undefined && ev.fromY !== undefined && lp) {
          const ang = Math.atan2(ev.fromY - lp.y, ev.fromX - lp.x);
          this.dirDamage.push({ angle: ang, timer: 0.75, maxTimer: 0.75 });
          if (this.dirDamage.length > 4) this.dirDamage.shift();
        }
      }
    } else if (ev.kind === 'explosion' && ev.x !== undefined && ev.y !== undefined) {
      gameAudio.playExplosion(vol);
      const r = ev.radius || 84;
      this.particles.push({
        x: ev.x,
        y: ev.y,
        vx: 0,
        vy: 0,
        size: r * 0.78,
        color: ev.color || '#fb923c',
        alpha: 0.95,
        life: 0.4,
        maxLife: 0.4,
        drag: 1,
        kind: 'ring',
      });
      this.spawnBurst(ev.x, ev.y, ev.color || '#fb923c', 26, 360, 'fire');
      this.spawnBurst(ev.x, ev.y, '#94a3b8', 12, 150, 'smoke');
      if (distToLocal < 660) {
        this.shakeMag = Math.max(this.shakeMag, 16 * (1 - distToLocal / 740));
      }
    } else if (ev.kind === 'crate_break' && ev.x !== undefined && ev.y !== undefined) {
      gameAudio.playExplosion(vol * 0.7);
      this.spawnBurst(ev.x, ev.y, '#fbbf24', 14, 240, 'spark');
      this.spawnBurst(ev.x, ev.y, '#64748b', 10, 140, 'smoke');
    } else if (ev.kind === 'pickup' && ev.pickupType && ev.x !== undefined && ev.y !== undefined) {
      if (ev.targetId === this.localId) {
        gameAudio.playPickup(ev.pickupType);
        const label =
          ev.pickupType === 'health'
            ? '+40 HP'
            : ev.pickupType === 'shield'
            ? '+40 SHD'
            : ev.pickupType === 'weapon_rocket'
            ? 'ROCKET LAUNCHER'
            : ev.pickupType === 'weapon_railgun'
            ? 'SNIPER RAILGUN'
            : ev.pickupType === 'weapon_flamethrower'
            ? 'FLAMETHROWER'
            : ev.pickupType === 'weapon_lightning'
            ? 'CHAIN LIGHTNING'
            : 'AMMO FULL';
        const color =
          ev.pickupType === 'health'
            ? '#34d399'
            : ev.pickupType === 'shield'
            ? '#38bdf8'
            : ev.pickupType === 'weapon_rocket'
            ? '#fb923c'
            : ev.pickupType === 'weapon_railgun'
            ? '#67e8f9'
            : ev.pickupType === 'weapon_flamethrower'
            ? '#f97316'
            : ev.pickupType === 'weapon_lightning'
            ? '#a5f3fc'
            : '#fbbf24';
        this.floatingTexts.push({
          id: `ft-${++this.ftCounter}`,
          x: ev.x,
          y: ev.y - 26,
          vy: -48,
          text: label,
          color,
          scale: ev.pickupType.startsWith('weapon_') ? 1.2 : 1.1,
          life: 1.0,
          maxLife: 1.0,
        });
        if (this.matchMode !== 'gun_game') {
          if (ev.pickupType === 'weapon_rocket') this.localWeapon = 'rocket';
          else if (ev.pickupType === 'weapon_railgun') this.localWeapon = 'railgun';
          else if (ev.pickupType === 'weapon_flamethrower') this.localWeapon = 'flamethrower';
          else if (ev.pickupType === 'weapon_lightning') this.localWeapon = 'lightning';
        }
      }
      this.spawnBurst(
        ev.x,
        ev.y,
        ev.pickupType === 'health'
          ? '#34d399'
          : ev.pickupType === 'shield'
          ? '#38bdf8'
          : ev.pickupType === 'weapon_rocket'
          ? '#fb923c'
          : ev.pickupType === 'weapon_railgun'
          ? '#67e8f9'
          : ev.pickupType === 'weapon_flamethrower'
          ? '#f97316'
          : ev.pickupType === 'weapon_lightning'
          ? '#a5f3fc'
          : '#fbbf24',
        12,
        160,
        'spark'
      );
    } else if (ev.kind === 'dash' && ev.x !== undefined && ev.y !== undefined) {
      if (ev.targetId === this.localId) gameAudio.playDash();
      this.spawnBurst(ev.x, ev.y, ev.color || '#22d3ee', 8, 120, 'spark');
    } else if (ev.kind === 'kill') {
      if (ev.killerId === this.localId) {
        gameAudio.playHit(true);
        haptic([20, 28, 36]);
        this.shakeMag = Math.max(this.shakeMag, 10.5);
        this.hitMarkerTimer = 0.28;
        this.hitMarkerKill = true;
        this.hitStopTimer = 0.045;
      }
      if (ev.x !== undefined && ev.y !== undefined) {
        const eff = ev.killEffectId || 'default';
        const effColor =
          eff === 'electric'
            ? '#a5f3fc'
            : eff === 'starburst'
            ? '#facc15'
            : eff === 'nova'
            ? '#e879f9'
            : eff === 'ember'
            ? '#f97316'
            : ev.victimColor || '#fb7185';
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: 0,
          vy: 0,
          size: eff === 'nova' ? 68 : 48,
          color: effColor,
          alpha: 0.95,
          life: 0.44,
          maxLife: 0.44,
          drag: 1,
          kind: 'ring',
        });
        this.spawnBurst(
          ev.x,
          ev.y,
          effColor,
          eff === 'starburst' ? 30 : 24,
          360,
          eff === 'electric' ? 'electric' : eff === 'ember' ? 'fire' : 'spark'
        );
      }
      if (ev.killerName && ev.victimName && ev.weapon) {
        this.killFeed.unshift({
          id: `kf-${Date.now()}-${Math.random()}`,
          killerName: ev.killerName,
          killerColor: ev.killerColor || '#22d3ee',
          victimName: ev.victimName,
          victimColor: ev.victimColor || '#fb7185',
          weapon: ev.weapon,
          timestamp: this.time,
        });
        if (this.killFeed.length > 4) this.killFeed.pop();
      }
    } else if (ev.kind === 'match_over') {
      this.finalizeMatchOver(ev.winnerId || null, ev.winnerTeam ?? null);
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    maxSpeed: number,
    kind: Particle['kind']
  ): void {
    if (this.quality === 'low' && kind === 'smoke') return;
    const scale = this.quality === 'low' ? 0.35 : this.quality === 'medium' ? 0.65 : 1;
    const finalCount = Math.max(1, Math.round(count * scale));
    const maxP = this.getMaxParticles();
    for (let i = 0; i < finalCount; i++) {
      if (this.particles.length >= maxP) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * maxSpeed;
      const life = 0.18 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: kind === 'smoke' ? 5 + Math.random() * 7 : 2.5 + Math.random() * 3.5,
        color,
        alpha: kind === 'smoke' ? 0.55 : 0.95,
        life,
        maxLife: life,
        drag: kind === 'smoke' ? 0.9 : 0.92,
        kind,
      });
    }
  }

  private grantXp(p: PlayerState, amount: number): void {
    p.xp += amount;
    if (p.xp >= p.nextLevelXp) {
      p.xp -= p.nextLevelXp;
      p.level += 1;
      p.nextLevelXp = getLevelXpRequired(p.level);
      const choices = pickRandomPerks(p.perks, 3);
      if (p.isBot) {
        p.pendingPerkChoices = choices;
        this.applyPerkToPlayer(p, choices[0]);
      } else {
        p.pendingPerkChoices = choices;
        this.emitGameEvent({ kind: 'level_up', targetId: p.id, level: p.level });
      }
    }
  }

  private findAutoAimTarget(shooter: PlayerState, desiredAngle: number, wideCone: boolean): PlayerState | null {
    let best: PlayerState | null = null;
    let bestScore = Infinity;
    const cone = wideCone ? Math.PI : AUTO_AIM_HALF_ANGLE;

    for (const p of this.players.values()) {
      if (p.id === shooter.id || !p.alive) continue;
      const dx = p.x - shooter.x;
      const dy = p.y - shooter.y;
      const dist = Math.hypot(dx, dy);
      if (dist > AUTO_AIM_RANGE || dist < 10) continue;
      const angleTo = Math.atan2(dy, dx);
      const diff = Math.abs(normalizeAngle(angleTo - desiredAngle));
      if (diff > cone) continue;

      let blocked = false;
      for (const w of ARENA_WALLS) {
        if (segmentIntersectsRect(shooter.x, shooter.y, p.x, p.y, w.x, w.y, w.w, w.h)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        for (const mw of this.movingWalls) {
          if (segmentIntersectsRect(shooter.x, shooter.y, p.x, p.y, mw.x, mw.y, mw.w, mw.h)) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) continue;

      const score = dist + diff * 320;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  private buildLocalInput(): InputPayload {
    let moveX = this.touchMoveX;
    let moveY = this.touchMoveY;

    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (kx !== 0 || ky !== 0) {
      const klen = Math.hypot(kx, ky);
      moveX = kx / klen;
      moveY = ky / klen;
    }

    const lp = this.players.get(this.localId);
    let aimAngle = this.lastAimAngle;

    if (this.touchAimActive && Math.hypot(this.touchAimX, this.touchAimY) > 0.12) {
      aimAngle = Math.atan2(this.touchAimY, this.touchAimX);
      this.lastAimAngle = aimAngle;
      if (lp) {
        const autoTarget = this.findAutoAimTarget(lp, aimAngle, false);
        this.autoAimTargetId = autoTarget?.id || null;
        if (autoTarget) aimAngle = Math.atan2(autoTarget.y - lp.y, autoTarget.x - lp.x);
      }
    } else if (this.mouseActive && lp && !this.touchAimActive && this.touchAimHoldTimer <= 0) {
      const wx = this.cameraX + (this.mouseScreenX - this.viewWidth / 2) / this.zoom;
      const wy = this.cameraY + (this.mouseScreenY - this.viewHeight / 2) / this.zoom;
      aimAngle = Math.atan2(wy - lp.y, wx - lp.x);
      this.lastAimAngle = aimAngle;
      this.autoAimTargetId = null;
    } else if (lp) {
      const holdAim = this.touchAimHoldTimer > 0 || this.touchAimActive;
      const refAngle =
        holdAim || Math.hypot(moveX, moveY) <= 0.2
          ? this.lastAimAngle
          : Math.atan2(moveY, moveX);
      const autoTarget = this.findAutoAimTarget(
        lp,
        refAngle,
        this.tapShotQueued || this.grenadeQueued
      );
      this.autoAimTargetId = autoTarget?.id || null;
      if ((this.tapShotQueued || this.grenadeQueued || this.touchFiring) && autoTarget) {
        aimAngle = Math.atan2(autoTarget.y - lp.y, autoTarget.x - lp.x);
        if (this.tapShotQueued || this.grenadeQueued) {
          this.lastAimAngle = aimAngle;
        }
      } else if (Math.hypot(moveX, moveY) > 0.2 && !holdAim) {
        aimAngle = Math.atan2(moveY, moveX);
        this.lastAimAngle = aimAngle;
      }
    }

    const firing = this.touchFiring || this.mouseDown || this.tapShotQueued;
    const dash = this.dashQueued;
    const reload = this.reloadQueued;
    const throwGrenade = this.grenadeQueued;
    const useAbility = this.abilityQueued;
    const useUlt = this.ultQueued;
    this.tapShotQueued = false;
    this.dashQueued = false;
    this.reloadQueued = false;
    this.grenadeQueued = false;
    this.abilityQueued = false;
    this.ultQueued = false;

    this.localInputBuf.moveX = moveX;
    this.localInputBuf.moveY = moveY;
    this.localInputBuf.aimAngle = aimAngle;
    this.localInputBuf.firing = firing;
    this.localInputBuf.dash = dash;
    this.localInputBuf.reload = reload;
    this.localInputBuf.throwGrenade = throwGrenade;
    this.localInputBuf.useAbility = useAbility;
    this.localInputBuf.useUlt = useUlt;
    this.localInputBuf.weapon = this.localWeapon;
    this.localInputBuf.seq = ++this.seq;
    return this.localInputBuf;
  }

  private update(dt: number): void {
    // Hit-stop micro freeze on kills (single-player / local feel)
    if (this.hitStopTimer > 0 && this.phase === 'PLAYING' && this.role !== 'host' && this.role !== 'guest') {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Slow-motion final kill sequence
    let simDt = dt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= dt;
      simDt = dt * 0.28;
      if (this.slowMoTimer <= 0 && this.phase === 'PLAYING') {
        const winId = this.pendingWinnerId;
        const winTeam = this.pendingWinnerTeam;
        this.pendingWinnerId = null;
        this.pendingWinnerTeam = null;
        this.finalizeMatchOver(winId, winTeam);
        if (this.role === 'host') {
          this.net.broadcast({
            type: 'event',
            event: { kind: 'match_over', winnerId: winId || undefined, winnerTeam: winTeam },
          });
        }
      }
    }

    this.time += simDt;
    if (this.touchAimHoldTimer > 0 && !this.touchAimActive && !this.touchFiring) {
      this.touchAimHoldTimer = Math.max(0, this.touchAimHoldTimer - dt);
    }

    if (this.phase === 'LOBBY' || this.phase === 'STAGING') {
      this.cameraX = ARENA_WIDTH / 2 + Math.sin(this.time * 0.22) * 180;
      this.cameraY = ARENA_HEIGHT / 2 + Math.cos(this.time * 0.18) * 100;
      this.updateParticles(dt);
      return;
    }

    // Replay playback on GAME_OVER screen
    if (this.replaying && this.replayBuffer.length > 0) {
      this.replayTimer += dt;
      if (this.replayTimer >= 0.04) {
        this.replayTimer = 0;
        this.replayIndex++;
        if (this.replayIndex >= this.replayBuffer.length) {
          this.replaying = false;
          this.emitHud();
        } else {
          const rf = this.replayBuffer[this.replayIndex];
          this.projectiles = rf.projectiles.map((rp, idx) => ({
            id: `rp-${idx}`,
            ownerId: '',
            weapon: 'rifle',
            x: rp.x,
            y: rp.y,
            prevX: rp.x - rp.vx * 0.03,
            prevY: rp.y - rp.vy * 0.03,
            vx: rp.vx,
            vy: rp.vy,
            damage: 0,
            radius: rp.radius,
            color: rp.color,
            glow: rp.color,
            life: 0.2,
            maxLife: 0.2,
            splashRadius: 0,
            knockback: 0,
          }));
          for (const pp of rf.players) {
            const p = this.players.get(pp.id);
            if (p) {
              p.x = pp.x;
              p.y = pp.y;
              p.aimAngle = pp.aimAngle;
              p.alive = pp.alive;
              p.muzzleFlashTimer = pp.muzzle ? 0.08 : 0;
              p.weapon = pp.weapon;
            }
          }
          const lp = this.players.get(this.localId);
          if (lp) {
            this.cameraX += (lp.x - this.cameraX) * 0.16;
            this.cameraY += (lp.y - this.cameraY) * 0.16;
          }
        }
      }
      this.updateParticles(dt);
      return;
    }

    if (this.announcement && this.time - this.announcement.timestamp > 2.6) {
      this.announcement = null;
    }

    if (this.phase === 'PLAYING') {
      if (this.paused && this.role === 'practice') {
        return;
      }

      let localInput: InputPayload;
      if (this.paused) {
        this.pausedInputBuf.aimAngle = this.lastAimAngle;
        this.pausedInputBuf.weapon = this.localWeapon;
        this.pausedInputBuf.seq = ++this.seq;
        localInput = this.pausedInputBuf;
      } else {
        localInput = this.buildLocalInput();
      }

      if (this.role === 'guest') {
        const sinceSnap = this.lastSnapshotAt > 0 ? performance.now() - this.lastSnapshotAt : 0;
        if (sinceSnap > 12000) {
          this.leaveToLobby();
          this.callbacks.onConnectionStatus('error', 'Lost connection to host.');
          return;
        }
        if (sinceSnap > 3500 && !this.snapshotStalled) {
          this.snapshotStalled = true;
          this.callbacks.onConnectionStatus('Connection to host stalled — waiting...');
        }
        this.inputSendAccum += dt;
        const firingChanged = localInput.firing !== this.lastSentFiring;
        if (
          this.inputSendAccum >= 0.032 ||
          firingChanged ||
          localInput.dash ||
          localInput.reload ||
          localInput.throwGrenade ||
          localInput.useAbility ||
          localInput.useUlt
        ) {
          this.inputSendAccum = 0;
          this.lastSentFiring = localInput.firing;
          this.net.sendToHost({ type: 'input', payload: localInput });
        }
        const snapAge = clamp((performance.now() - this.lastSnapshotAt) / 1000, 0, 0.07);
        this.players.forEach((p) => {
          if (p.targetX !== undefined && p.targetY !== undefined) {
            const predX = p.targetX + p.vx * snapAge;
            const predY = p.targetY + p.vy * snapAge;
            const distErr = Math.hypot(predX - p.x, predY - p.y);
            if (distErr > 180) {
              // Respawn or teleporter jump: snap immediately instead of sliding across walls
              p.x = p.targetX;
              p.y = p.targetY;
            } else {
              const blend = 1 - Math.exp(-18 * dt);
              p.x += (predX - p.x) * blend;
              p.y += (predY - p.y) * blend;
            }
          }
          if (p.id === this.localId && p.alive) p.aimAngle = localInput.aimAngle;
          else if (p.targetAim !== undefined) {
            p.aimAngle = lerpAngle(p.aimAngle, p.targetAim, 1 - Math.exp(-18 * dt));
          }
          if (p.alive && Math.hypot(p.vx, p.vy) > 20) p.walkPhase += dt * 15;
          if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
          if (p.activeEmote) {
            p.activeEmote.timer -= dt;
            if (p.activeEmote.timer <= 0) p.activeEmote = null;
          }
        });
        for (const proj of this.projectiles) {
          proj.prevX = proj.x;
          proj.prevY = proj.y;
          proj.x += proj.vx * dt;
          proj.y += proj.vy * dt;
        }
      } else {
        this.matchTime += simDt;
        this.tick++;
        this.stepSimulation(simDt, localInput);

        if (this.role === 'host' && this.net.hasConnectedPeers()) {
          this.snapshotAccum += dt;
          if (this.snapshotAccum >= 0.045) {
            this.snapshotAccum = 0;
            this.net.broadcast({ type: 'snapshot', data: this.buildSnapshot() });
          }
        }
      }

      // Record compact kill-cam replay frame (~25 Hz, ~12.5 Hz on low quality)
      this.replayRecordAccum += dt;
      const replayInterval = this.quality === 'low' ? 0.08 : 0.04;
      if (this.replayRecordAccum >= replayInterval) {
        this.replayRecordAccum = 0;
        const rfPlayers: ReplayFrame['players'] = [];
        this.players.forEach((p) => {
          if (p.isZombie) return;
          rfPlayers.push({
            id: p.id,
            name: p.name,
            heroId: p.heroId,
            x: Math.round(p.x),
            y: Math.round(p.y),
            aimAngle: Math.round(p.aimAngle * 100) / 100,
            alive: p.alive,
            color: HEROES[p.heroId].color,
            muzzle: p.muzzleFlashTimer > 0,
            weapon: p.weapon,
            skinId: p.skinId,
          });
        });
        const projCount = Math.min(24, this.projectiles.length);
        const rfProjs: ReplayFrame['projectiles'] = new Array(projCount);
        for (let i = 0; i < projCount; i++) {
          const pr = this.projectiles[i];
          rfProjs[i] = {
            x: Math.round(pr.x),
            y: Math.round(pr.y),
            vx: Math.round(pr.vx),
            vy: Math.round(pr.vy),
            radius: pr.radius,
            color: pr.color,
          };
        }
        this.replayBuffer.push({
          t: this.time,
          players: rfPlayers,
          projectiles: rfProjs,
        });
        const maxFrames = this.quality === 'low' ? 60 : 110;
        if (this.replayBuffer.length > maxFrames) this.replayBuffer.shift();
      }

      // Ramp dynamic music intensity near match end
      let maxProg = 0;
      if (this.matchMode === 'tdm') {
        maxProg = Math.max(this.teamKills[0], this.teamKills[1]) / TDM_WIN_KILLS;
      } else if (this.matchMode === 'koth') {
        this.players.forEach((p) => {
          maxProg = Math.max(maxProg, p.kothScore / KOTH_WIN_SCORE);
        });
      } else if (this.matchMode === 'gun_game') {
        this.players.forEach((p) => {
          maxProg = Math.max(maxProg, p.gunGameTier / GUN_GAME_LADDER.length);
        });
      } else if (this.matchMode === 'zombie') {
        maxProg = Math.min(1, (this.zombieWave - 1) / 8);
      } else if (this.matchMode === 'last_stand') {
        let aliveCount = 0;
        this.players.forEach((p) => {
          if (p.alive) aliveCount++;
        });
        maxProg = aliveCount <= 2 ? 0.92 : Math.min(0.85, (900 - this.zone.radius) / 700);
      } else {
        this.players.forEach((p) => {
          maxProg = Math.max(maxProg, p.kills / WIN_KILLS);
        });
      }
      const targetIntensity = clamp(maxProg, 0, 1);
      if (Math.abs(targetIntensity - this.musicIntensity) > 0.05) {
        this.musicIntensity = targetIntensity;
        gameAudio.setMusicIntensity(targetIntensity);
      }

      const lp = this.players.get(this.localId);
      if (lp && lp.alive) gameAudio.maybePlayLowHealthAlarm(lp.hp / lp.maxHp);
    }

    const lp = this.players.get(this.localId);
    if (lp) {
      const followBlend = 1 - Math.exp(-10 * dt);
      this.cameraX += (lp.x - this.cameraX) * followBlend;
      this.cameraY += (lp.y - this.cameraY) * followBlend;
    }

    const halfW = this.viewWidth / (2 * this.zoom);
    const halfH = this.viewHeight / (2 * this.zoom);
    this.cameraX = halfW * 2 < ARENA_WIDTH ? clamp(this.cameraX, halfW, ARENA_WIDTH - halfW) : ARENA_WIDTH / 2;
    this.cameraY = halfH * 2 < ARENA_HEIGHT ? clamp(this.cameraY, halfH, ARENA_HEIGHT - halfH) : ARENA_HEIGHT / 2;

    this.shakeMag = Math.max(0, this.shakeMag - dt * 32);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    let ddWrite = 0;
    for (let i = 0; i < this.dirDamage.length; i++) {
      const d = this.dirDamage[i];
      d.timer -= dt;
      if (d.timer > 0) this.dirDamage[ddWrite++] = d;
    }
    this.dirDamage.length = ddWrite;

    let kfWrite = 0;
    for (let i = 0; i < this.killFeed.length; i++) {
      const k = this.killFeed[i];
      if (this.time - k.timestamp < 5.0) this.killFeed[kfWrite++] = k;
    }
    this.killFeed.length = kfWrite;

    this.updateParticles(simDt);
    this.updateBeams(simDt);
    this.updateFloatingTexts(simDt);

    const hudInterval = this.quality === 'low' ? 0.1 : 0.08;
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= hudInterval) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private triggerRandomChaosEvent(): void {
    const allEvents: ChaosEventType[] = [
      'SUPPLY_DROP',
      'OVERDRIVE',
      'METEOR_STRIKE',
      'LOW_GRAVITY',
      'MIRROR_CONTROLS',
      'GIANT_BULLETS',
      'INVISIBLE',
      'BOMB_RAIN',
      'REGEN_ZONE',
    ];
    const options = allEvents.filter((t) => t !== this.lastChaosType);
    const chosen = options[Math.floor(Math.random() * options.length)];
    this.lastChaosType = chosen;

    if (chosen === 'SUPPLY_DROP') {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * Math.min(200, this.zone.radius * 0.55);
      const x = clamp(this.zone.centerX + Math.cos(ang) * dist, 140, ARENA_WIDTH - 140);
      const y = clamp(this.zone.centerY + Math.sin(ang) * dist, 140, ARENA_HEIGHT - 140);
      this.supplyDrops.push({ id: `sd-${++this.hazardCounter}`, x, y, timer: 2.4, maxTimer: 2.4 });
      this.activeChaos = { type: 'SUPPLY_DROP', timer: 3.5, maxTimer: 3.5 };
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'SUPPLY_DROP',
        title: 'SUPPLY DROP!',
        subtitle: 'Heavy weapons incoming',
        color: '#fbbf24',
      });
    } else if (chosen === 'OVERDRIVE') {
      this.activeChaos = { type: 'OVERDRIVE', timer: OVERDRIVE_DURATION, maxTimer: OVERDRIVE_DURATION };
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'OVERDRIVE',
        title: 'OVERDRIVE!',
        subtitle: 'Faster speed & fire rate',
        color: '#fde047',
      });
    } else if (chosen === 'METEOR_STRIKE') {
      this.activeChaos = {
        type: 'METEOR_STRIKE',
        timer: METEOR_STRIKE_DURATION,
        maxTimer: METEOR_STRIKE_DURATION,
      };
      this.meteorSpawnAccum = 0.2;
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'METEOR_STRIKE',
        title: 'METEOR STRIKE!',
        subtitle: 'Dodge the warning rings',
        color: '#f97316',
      });
    } else if (chosen === 'LOW_GRAVITY') {
      this.activeChaos = { type: 'LOW_GRAVITY', timer: 11, maxTimer: 11 };
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'LOW_GRAVITY',
        title: 'LOW GRAVITY!',
        subtitle: 'Hyper speed & floaty boosts',
        color: '#38bdf8',
      });
    } else if (chosen === 'MIRROR_CONTROLS') {
      this.activeChaos = { type: 'MIRROR_CONTROLS', timer: 7.5, maxTimer: 7.5 };
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'MIRROR_CONTROLS',
        title: 'MIRROR CONTROLS!',
        subtitle: 'Left is right · Stay sharp!',
        color: '#e879f9',
      });
    } else if (chosen === 'GIANT_BULLETS') {
      this.activeChaos = { type: 'GIANT_BULLETS', timer: 11, maxTimer: 11 };
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'GIANT_BULLETS',
        title: 'GIANT BULLETS!',
        subtitle: 'Massive projectiles & damage',
        color: '#fb923c',
      });
    } else if (chosen === 'INVISIBLE') {
      this.activeChaos = { type: 'INVISIBLE', timer: 8.5, maxTimer: 8.5 };
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'INVISIBLE',
        title: 'CLOAK STORM!',
        subtitle: 'All fighters partially invisible',
        color: '#94a3b8',
      });
    } else if (chosen === 'BOMB_RAIN') {
      this.activeChaos = { type: 'BOMB_RAIN', timer: 8.5, maxTimer: 8.5 };
      this.meteorSpawnAccum = 0.25;
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'BOMB_RAIN',
        title: 'BOMB RAIN!',
        subtitle: 'Explosive drops across arena',
        color: '#ef4444',
      });
    } else {
      this.activeChaos = { type: 'REGEN_ZONE', timer: 10, maxTimer: 10 };
      this.domes.push({
        id: `rg-${++this.hazardCounter}`,
        ownerId: 'arena',
        team: 0,
        x: this.zone.centerX,
        y: this.zone.centerY,
        radius: 135,
        life: 10,
        maxLife: 10,
        color: '#34d399',
        isHealField: true,
      });
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'REGEN_ZONE',
        title: 'SANCTUARY!',
        subtitle: 'Regen field active at center',
        color: '#34d399',
      });
    }
  }

  private isEnemy(a: PlayerState, b: PlayerState): boolean {
    if (a.id === b.id) return false;
    if (this.matchMode === 'tdm' || this.matchMode === 'zombie') return a.team !== b.team;
    return true;
  }

  private getTrailColor(p: PlayerState, fallback: string): string {
    const tid = p.trailId || 'default';
    if (tid === 'default') return fallback;
    return BULLET_TRAILS.find((t) => t.id === tid)?.color || fallback;
  }

  private triggerHeroAbility(p: PlayerState): void {
    const hero = HEROES[p.heroId];
    p.abilityCooldown = hero.abilityCooldown;
    p.abilityMaxCooldown = hero.abilityCooldown;
    if (p.id === this.localId) this.localAbilitiesUsed += 1;
    this.emitGameEvent({ kind: 'ability', targetId: p.id, x: p.x, y: p.y, color: hero.color });

    if (p.heroId === 'commando') {
      // Tactical Stim: speed + rapid fire + instant reload
      p.stimTimer = 3.6;
      const spec = WEAPONS[p.weapon];
      p.ammo.mag[p.weapon] = spec.magSize;
      p.reloading = false;
      p.reloadProgress = 0;
      this.reloadTimers.delete(p.id);
      this.floatingTexts.push({
        id: `ft-${++this.ftCounter}`,
        x: p.x,
        y: p.y - 38,
        vy: -42,
        text: 'STIM!',
        color: '#38bdf8',
        scale: 1.15,
        life: 0.9,
        maxLife: 0.9,
      });
    } else if (p.heroId === 'cyborg') {
      // Aegis Dome
      p.shield = Math.min(p.maxShield, p.shield + 28);
      this.domes.push({
        id: `dm-${++this.hazardCounter}`,
        ownerId: p.id,
        team: p.team,
        x: p.x,
        y: p.y,
        radius: 82,
        life: 5.5,
        maxLife: 5.5,
        color: '#f59e0b',
      });
    } else if (p.heroId === 'shadow') {
      // Shadow Cloak
      p.cloakTimer = 3.8;
      p.stimTimer = Math.max(p.stimTimer, 1.8);
    } else if (p.heroId === 'medic') {
      // Nano Field
      this.domes.push({
        id: `hf-${++this.hazardCounter}`,
        ownerId: p.id,
        team: p.team,
        x: p.x,
        y: p.y,
        radius: 96,
        life: 6.0,
        maxLife: 6.0,
        color: '#34d399',
        isHealField: true,
      });
    } else if (p.heroId === 'pyro') {
      // Flame Ring
      this.emitGameEvent({ kind: 'explosion', x: p.x, y: p.y, radius: 135, color: '#f97316' });
      this.players.forEach((other) => {
        if (!other.alive || !this.isEnemy(p, other)) return;
        if (Math.hypot(other.x - p.x, other.y - p.y) <= 145) {
          other.burnTimer = 3.4;
          other.burnTickTimer = 0.2;
          other.burnOwnerId = p.id;
          this.applyDamage(other, 28, p.id, 'ability', other.x, other.y, p.x, p.y);
        }
      });
    } else if (p.heroId === 'volt') {
      // Static Surge: zap up to 3 nearest enemies
      const enemies = Array.from(this.players.values())
        .filter((o) => o.alive && this.isEnemy(p, o) && Math.hypot(o.x - p.x, o.y - p.y) <= 290)
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
        .slice(0, 3);
      for (const e of enemies) {
        e.slowTimer = Math.max(e.slowTimer, 1.8);
        this.emitGameEvent({
          kind: 'beam',
          targetId: p.id,
          x: p.x,
          y: p.y,
          x2: e.x,
          y2: e.y,
          color: '#a5f3fc',
          glow: '#818cf8',
          jagged: true,
        });
        this.applyDamage(e, 32, p.id, 'ability', e.x, e.y, p.x, p.y);
      }
    }
  }

  private triggerHeroUlt(p: PlayerState): void {
    const hero = HEROES[p.heroId];
    p.ultCharge = 0;
    this.emitGameEvent({ kind: 'ult', targetId: p.id, x: p.x, y: p.y, color: hero.color });
    this.emitGameEvent({
      kind: 'announcement',
      announcerType: 'ULTIMATE',
      title: hero.ultName.toUpperCase() + '!',
      subtitle: p.name,
      color: hero.color,
    });

    if (p.heroId === 'commando') {
      // Orbital Barrage: 5 missiles ahead of aim / toward enemies
      for (let i = 0; i < 5; i++) {
        const dist = 120 + i * 62;
        const spread = (Math.random() - 0.5) * 140;
        const bx = clamp(p.x + Math.cos(p.aimAngle) * dist + spread, 60, ARENA_WIDTH - 60);
        const by = clamp(p.y + Math.sin(p.aimAngle) * dist + (Math.random() - 0.5) * 140, 60, ARENA_HEIGHT - 60);
        this.meteors.push({
          id: `ult-b-${++this.hazardCounter}`,
          x: bx,
          y: by,
          radius: 82,
          timer: 0.75 + i * 0.2,
          maxTimer: 1.5,
          isBomb: true,
          ownerId: p.id,
        });
      }
    } else if (p.heroId === 'cyborg') {
      // Overcharge Nova: EMP Blast + Full Shield Restore
      p.shield = p.maxShield;
      this.emitGameEvent({ kind: 'explosion', x: p.x, y: p.y, radius: 220, color: '#38bdf8' });
      this.players.forEach((o) => {
        if (!o.alive || !this.isEnemy(p, o)) return;
        if (Math.hypot(o.x - p.x, o.y - p.y) <= 230) {
          o.shield = 0;
          o.slowTimer = 2.6;
          this.applyDamage(o, 58, p.id, 'ability', o.x, o.y, p.x, p.y);
        }
      });
    } else if (p.heroId === 'shadow') {
      // Phantom Strike blink + lethal slash burst (resolve walls so player never gets stuck inside one)
      let destX = clamp(p.x + Math.cos(p.aimAngle) * 210, 22 + PLAYER_RADIUS, ARENA_WIDTH - 22 - PLAYER_RADIUS);
      let destY = clamp(p.y + Math.sin(p.aimAngle) * 210, 22 + PLAYER_RADIUS, ARENA_HEIGHT - 22 - PLAYER_RADIUS);
      for (const w of ARENA_WALLS) {
        const res = resolveCircleRect(destX, destY, PLAYER_RADIUS, w.x, w.y, w.w, w.h);
        destX = res.x;
        destY = res.y;
      }
      for (const mw of this.movingWalls) {
        const res = resolveCircleRect(destX, destY, PLAYER_RADIUS, mw.x, mw.y, mw.w, mw.h);
        destX = res.x;
        destY = res.y;
      }
      destX = clamp(destX, 22 + PLAYER_RADIUS, ARENA_WIDTH - 22 - PLAYER_RADIUS);
      destY = clamp(destY, 22 + PLAYER_RADIUS, ARENA_HEIGHT - 22 - PLAYER_RADIUS);
      this.spawnBurst(p.x, p.y, '#c084fc', 16, 200, 'electric');
      p.x = destX;
      p.y = destY;
      p.cloakTimer = 2.0;
      this.emitGameEvent({ kind: 'explosion', x: p.x, y: p.y, radius: 130, color: '#c084fc' });
      this.players.forEach((o) => {
        if (!o.alive || !this.isEnemy(p, o)) return;
        if (Math.hypot(o.x - p.x, o.y - p.y) <= 135) {
          this.applyDamage(o, 78, p.id, 'ability', o.x, o.y, p.x, p.y);
        }
      });
    } else if (p.heroId === 'medic') {
      // Sanctuary: Full heal + large regen dome
      this.domes.push({
        id: `sanc-${++this.hazardCounter}`,
        ownerId: p.id,
        team: p.team,
        x: p.x,
        y: p.y,
        radius: 125,
        life: 6.0,
        maxLife: 6.0,
        color: '#34d399',
        isHealField: true,
      });
      this.players.forEach((ally) => {
        if (!ally.alive || (ally.id !== p.id && this.isEnemy(p, ally))) return;
        ally.hp = ally.maxHp;
        ally.shield = ally.maxShield;
        ally.stimTimer = 4.5;
        this.spawnBurst(ally.x, ally.y, '#34d399', 16, 180, 'heal');
      });
    } else if (p.heroId === 'pyro') {
      // Meteor Inferno: 4 firebombs
      const targets = Array.from(this.players.values()).filter((o) => o.alive && this.isEnemy(p, o));
      for (let i = 0; i < 4; i++) {
        const t = targets[i % Math.max(1, targets.length)];
        const mx = t
          ? clamp(t.x + (Math.random() - 0.5) * 90, 70, ARENA_WIDTH - 70)
          : 150 + Math.random() * (ARENA_WIDTH - 300);
        const my = t
          ? clamp(t.y + (Math.random() - 0.5) * 90, 70, ARENA_HEIGHT - 70)
          : 150 + Math.random() * (ARENA_HEIGHT - 300);
        this.meteors.push({
          id: `ult-m-${++this.hazardCounter}`,
          x: mx,
          y: my,
          radius: 86,
          timer: 0.9 + i * 0.25,
          maxTimer: 1.6,
          ownerId: p.id,
        });
      }
    } else if (p.heroId === 'volt') {
      // Thunderstorm
      const enemies = Array.from(this.players.values())
        .filter((o) => o.alive && this.isEnemy(p, o))
        .slice(0, 5);
      for (const e of enemies) {
        this.emitGameEvent({
          kind: 'beam',
          targetId: p.id,
          x: e.x,
          y: Math.max(0, e.y - 240),
          x2: e.x,
          y2: e.y,
          color: '#e0f2fe',
          glow: '#818cf8',
          jagged: true,
        });
        e.slowTimer = 2.2;
        this.applyDamage(e, 68, p.id, 'ability', e.x, e.y, p.x, p.y);
      }
    }
  }

  private stepSimulation(dt: number, localInput: InputPayload): void {
    // 0. Chaos Events Scheduler (disabled in zombie mode)
    if (this.matchMode !== 'zombie') {
      this.nextChaosTimer -= dt;
      if (this.nextChaosTimer <= 0) {
        this.nextChaosTimer = CHAOS_EVENT_INTERVAL;
        this.triggerRandomChaosEvent();
      }
    }
    if (this.activeChaos) {
      this.activeChaos.timer -= dt;
      if (this.activeChaos.type === 'METEOR_STRIKE' || this.activeChaos.type === 'BOMB_RAIN') {
        this.meteorSpawnAccum -= dt;
        const isBomb = this.activeChaos.type === 'BOMB_RAIN';
        if (this.meteorSpawnAccum <= 0) {
          this.meteorSpawnAccum = isBomb ? 0.55 : 0.85;
          const alive = Array.from(this.players.values()).filter((p) => p.alive);
          const anchor = alive.length > 0 ? alive[Math.floor(Math.random() * alive.length)] : null;
          const mx = anchor
            ? clamp(anchor.x + (Math.random() - 0.5) * 320, 80, ARENA_WIDTH - 80)
            : 200 + Math.random() * (ARENA_WIDTH - 400);
          const my = anchor
            ? clamp(anchor.y + (Math.random() - 0.5) * 260, 80, ARENA_HEIGHT - 80)
            : 180 + Math.random() * (ARENA_HEIGHT - 360);
          this.meteors.push({
            id: `mt-${++this.hazardCounter}`,
            x: mx,
            y: my,
            radius: isBomb ? 66 : 74,
            timer: isBomb ? 1.2 : 1.55,
            maxTimer: isBomb ? 1.2 : 1.55,
            isBomb,
          });
        }
      }
      if (this.activeChaos.timer <= 0) this.activeChaos = null;
    }

    // Update Moving Walls (Cyber Facility)
    for (const mw of this.movingWalls) {
      const offset = Math.sin(this.time * mw.speed + mw.phase) * mw.range;
      if (mw.axis === 'x') mw.x = mw.baseX + offset;
      else mw.y = mw.baseY + offset;
    }

    // Update Shield Domes & Heal Fields
    let dmWrite = 0;
    for (let i = 0; i < this.domes.length; i++) {
      const d = this.domes[i];
      d.life -= dt;
      if (d.life <= 0) continue;
      if (d.isHealField) {
        this.players.forEach((p) => {
          if (!p.alive) return;
          if (Math.hypot(p.x - d.x, p.y - d.y) <= d.radius) {
            if (d.ownerId === 'arena' || p.team === d.team || p.id === d.ownerId) {
              p.hp = Math.min(p.maxHp, p.hp + 22 * dt);
            }
          }
        });
      }
      this.domes[dmWrite++] = d;
    }
    this.domes.length = dmWrite;

    // Update King of the Hill Zone
    if (this.matchMode === 'koth' && this.kothZone) {
      const kz = this.kothZone;
      kz.moveTimer -= dt;
      if (kz.moveTimer <= 0) {
        this.kothIdx = (this.kothIdx + 1) % KOTH_WAYPOINTS.length;
        const wp = KOTH_WAYPOINTS[this.kothIdx];
        kz.x = wp.x;
        kz.y = wp.y;
        kz.moveTimer = 26;
        this.spawnBurst(kz.x, kz.y, '#facc15', 16, 220, 'spark');
      }
      const inside: PlayerState[] = [];
      this.players.forEach((p) => {
        if (p.alive && Math.hypot(p.x - kz.x, p.y - kz.y) <= kz.radius) inside.push(p);
      });
      if (inside.length === 1) {
        kz.contested = false;
        kz.ownerId = inside[0].id;
        kz.ownerTeam = inside[0].team;
        this.kothScoreAccum += dt;
        if (this.kothScoreAccum >= 0.45) {
          this.kothScoreAccum = 0;
          inside[0].kothScore = Math.min(KOTH_WIN_SCORE, inside[0].kothScore + 1);
          this.grantXp(inside[0], 6);
          if (inside[0].kothScore >= KOTH_WIN_SCORE && this.phase === 'PLAYING' && this.slowMoTimer <= 0) {
            this.queueMatchWin(inside[0].id, inside[0].team);
          }
        }
      } else if (inside.length > 1) {
        kz.contested = true;
        kz.ownerId = null;
      } else {
        kz.contested = false;
        kz.ownerId = null;
        kz.ownerTeam = null;
      }
    }

    // Update Zombie Waves
    if (this.matchMode === 'zombie') {
      if (this.zombieSpawnQueue > 0) {
        this.zombieSpawnTimer -= dt;
        if (this.zombieSpawnTimer <= 0) {
          this.zombieSpawnQueue -= 1;
          this.zombieSpawnTimer = Math.max(0.42, 1.35 - this.zombieWave * 0.08);
          const roll = Math.random();
          const kind =
            this.zombieWave >= 3 && roll < 0.18
              ? 'brute'
              : this.zombieWave >= 2 && roll < 0.38
                ? 'spitter'
                : this.zombieWave >= 2 && roll < 0.62
                  ? 'sprinter'
                  : 'walker';
          this.spawnZombie(kind);
        }
      } else {
        let aliveZombies = 0;
        this.players.forEach((p) => {
          if (p.isZombie && p.alive) aliveZombies++;
        });
        if (aliveZombies === 0) {
          if (this.zombieWaveDelay <= 0) {
            this.zombieWaveDelay = 2.6;
            const lp = this.players.get(this.localId);
            if (lp && lp.alive) {
              lp.hp = Math.min(lp.maxHp, lp.hp + 35);
              lp.shield = Math.min(lp.maxShield, lp.shield + 25);
              this.grantXp(lp, 90);
            }
            this.emitGameEvent({
              kind: 'announcement',
              announcerType: 'WAVE_CLEAR',
              title: `WAVE ${this.zombieWave} CLEAR!`,
              subtitle: 'Prepare for next wave',
              color: '#a3e635',
            });
          } else {
            this.zombieWaveDelay -= dt;
            if (this.zombieWaveDelay <= 0) {
              this.zombieWave += 1;
              this.zombieSpawnQueue = 4 + this.zombieWave * 2;
              this.zombieSpawnTimer = 0.6;
              // Cleanup dead zombie entities and their timers
              this.players.forEach((p, id) => {
                if (p.isZombie && !p.alive) {
                  this.players.delete(id);
                  this.fireCooldowns.delete(id);
                  this.reloadTimers.delete(id);
                }
              });
              // Spawn Cyber Titan boss on every 3rd wave
              if (this.zombieWave % 3 === 0) {
                this.spawnZombie('boss');
              }
            }
          }
        }
      }
    }

    // Update Supply Drops landing
    let sdWrite = 0;
    for (let i = 0; i < this.supplyDrops.length; i++) {
      const sd = this.supplyDrops[i];
      sd.timer -= dt;
      if (sd.timer <= 0) {
        this.emitGameEvent({ kind: 'explosion', x: sd.x, y: sd.y, radius: 64, color: '#fbbf24' });
        const pool: PickupType[] = [
          'weapon_rocket',
          'weapon_railgun',
          'weapon_flamethrower',
          'weapon_lightning',
        ];
        const heavyType = pool[Math.floor(Math.random() * pool.length)];
        this.pickups.push({
          id: `sd-w-${++this.hazardCounter}`,
          type: heavyType,
          x: sd.x - 24,
          y: sd.y,
          active: true,
          respawnTimer: 0,
          bobPhase: 0,
          isCrateDrop: true,
        });
        this.pickups.push({
          id: `sd-s-${++this.hazardCounter}`,
          type: 'shield',
          x: sd.x + 24,
          y: sd.y,
          active: true,
          respawnTimer: 0,
          bobPhase: 1.2,
          isCrateDrop: true,
        });
      } else {
        this.supplyDrops[sdWrite++] = sd;
      }
    }
    this.supplyDrops.length = sdWrite;

    // Update Meteor Strikes & Bomb Rain exploding
    let mtWrite = 0;
    for (let i = 0; i < this.meteors.length; i++) {
      const mt = this.meteors[i];
      mt.timer -= dt;
      if (mt.timer <= 0) {
        this.emitGameEvent({
          kind: 'explosion',
          x: mt.x,
          y: mt.y,
          radius: mt.radius,
          color: mt.isBomb ? '#ef4444' : '#f97316',
        });
        this.players.forEach((p) => {
          if (!p.alive) return;
          if (mt.ownerId) {
            if (p.id === mt.ownerId) return;
            const owner = this.players.get(mt.ownerId);
            if (owner?.isZombie && p.isZombie) return;
          }
          if (Math.hypot(p.x - mt.x, p.y - mt.y) <= mt.radius + PLAYER_RADIUS) {
            this.applyDamage(
              p,
              mt.isBomb ? 44 : 46,
              mt.ownerId || 'meteor',
              mt.ownerId ? 'ability' : 'meteor',
              mt.x,
              mt.y
            );
          }
        });
      } else {
        this.meteors[mtWrite++] = mt;
      }
    }
    this.meteors.length = mtWrite;

    // Update Lava Foundry periodic hazard pools
    this.lavaTickAccum += dt;
    const applyLavaTick = this.lavaTickAccum >= 0.45;
    if (applyLavaTick) this.lavaTickAccum = 0;

    for (const pool of this.lavaPools) {
      pool.timer -= dt;
      if (pool.timer <= 0) {
        if (pool.phase === 'idle') {
          pool.phase = 'warning';
          pool.timer = 2.4;
        } else if (pool.phase === 'warning') {
          pool.phase = 'active';
          pool.timer = 4.2;
          this.emitGameEvent({ kind: 'explosion', x: pool.x, y: pool.y, radius: pool.radius * 0.85, color: '#f97316' });
        } else {
          pool.phase = 'idle';
          pool.timer = 6.0;
        }
      }
      if (pool.phase === 'active' && applyLavaTick) {
        this.players.forEach((p) => {
          if (!p.alive) return;
          if (Math.hypot(p.x - pool.x, p.y - pool.y) <= pool.radius) {
            this.applyDamage(p, 11, 'lava', 'lava', pool.x, pool.y);
          }
        });
      }
    }

    // Shrinking Safe Zone
    if (this.zone.active) {
      if (this.zone.radius > this.zone.minRadius) {
        const fast = this.matchMode === 'last_stand';
        const shrinkRate = fast ? 17.5 : this.matchTime > 50 ? 9.5 : 6.8;
        this.zone.radius = Math.max(this.zone.minRadius, this.zone.radius - shrinkRate * dt);
      }
      if (this.zone.radius < 360) {
        this.zone.stage = 3;
        this.zone.damagePerSec = this.matchMode === 'last_stand' ? 24 : 14;
      } else if (this.zone.radius < 600) {
        this.zone.stage = 2;
        this.zone.damagePerSec = this.matchMode === 'last_stand' ? 18 : 11;
      } else {
        this.zone.stage = 1;
        this.zone.damagePerSec = this.matchMode === 'last_stand' ? 12 : 8;
      }
    }

    this.zoneDamageAccum += dt;
    const applyZoneTick = this.zoneDamageAccum >= 0.5;
    if (applyZoneTick) this.zoneDamageAccum = 0;

    this.survivalXpAccum += dt;
    const grantSurvivalXp = this.survivalXpAccum >= 1.0;
    if (grantSurvivalXp) this.survivalXpAccum = 0;

    // Leader kills for Comeback Surge check
    let leaderKills = 0;
    this.players.forEach((p) => {
      if (!p.isZombie && p.kills > leaderKills) leaderKills = p.kills;
    });

    const overdrive = this.activeChaos?.type === 'OVERDRIVE';
    const lowGravity = this.activeChaos?.type === 'LOW_GRAVITY';
    const mirrorControls = this.activeChaos?.type === 'MIRROR_CONTROLS';
    const doubleSpeedMut = this.activeMutator === 'double_speed';

    // Players
    this.players.forEach((p) => {
      if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
      if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
      if (p.spawnShieldTimer > 0) p.spawnShieldTimer = Math.max(0, p.spawnShieldTimer - dt);
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      if (p.abilityCooldown > 0) p.abilityCooldown = Math.max(0, p.abilityCooldown - dt);
      if (p.grenadeCooldown > 0) p.grenadeCooldown = Math.max(0, p.grenadeCooldown - dt);
      if (p.cloakTimer > 0) p.cloakTimer = Math.max(0, p.cloakTimer - dt);
      if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);
      if (p.stimTimer > 0) p.stimTimer = Math.max(0, p.stimTimer - dt);
      if (p.teleportCooldown > 0) p.teleportCooldown = Math.max(0, p.teleportCooldown - dt);
      if (p.activeEmote) {
        p.activeEmote.timer -= dt;
        if (p.activeEmote.timer <= 0) p.activeEmote = null;
      }

      const fc = this.fireCooldowns.get(p.id) || 0;
      if (fc > 0) this.fireCooldowns.set(p.id, Math.max(0, fc - dt));

      if (!p.alive) {
        if (p.isZombie || p.eliminatedPermanent) return;
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) this.respawnPlayer(p);
        return;
      }

      p.survivalTime += dt;
      if (grantSurvivalXp && !p.isZombie) {
        this.grantXp(p, 3);
        p.ultCharge = Math.min(100, p.ultCharge + 2);
      }

      // Comeback Surge mechanic (+25% damage when trailing by 3+ kills)
      const wasComeback = p.comebackActive;
      if (this.matchMode === 'tdm') {
        const myTeam = this.teamKills[p.team];
        const oppTeam = this.teamKills[p.team === 0 ? 1 : 0];
        p.comebackActive = oppTeam - myTeam >= 4;
      } else if (this.matchMode === 'zombie' || this.matchMode === 'last_stand') {
        p.comebackActive = false;
      } else {
        p.comebackActive = !p.isZombie && leaderKills - p.kills >= 3;
      }
      if (p.comebackActive && !wasComeback && p.id === this.localId) {
        this.emitGameEvent({
          kind: 'announcement',
          announcerType: 'COMEBACK',
          title: 'COMEBACK SURGE!',
          subtitle: '+25% damage boost active',
          color: '#f59e0b',
        });
      }

      // Burn DoT tick
      if (p.burnTimer > 0) {
        p.burnTimer = Math.max(0, p.burnTimer - dt);
        p.burnTickTimer -= dt;
        if (p.burnTickTimer <= 0) {
          p.burnTickTimer = 0.5;
          this.applyDamage(p, 6, p.burnOwnerId || 'lava', 'burn', p.x, p.y);
          this.spawnBurst(p.x, p.y, '#f97316', 3, 70, 'fire');
          if (!p.alive) return;
        }
      }

      // Zombie AI (walker, sprinter, brute, spitter, boss)
      if (p.isZombie) {
        const target = this.players.get(this.localId);
        if (target && target.alive) {
          const dx = target.x - p.x;
          const dy = target.y - p.y;
          const dist = Math.hypot(dx, dy);
          const isSpitter = p.zombieKind === 'spitter';
          const isBoss = p.zombieKind === 'boss';
          const baseSpd = isBoss
            ? 122
            : p.zombieKind === 'sprinter'
              ? 235
              : p.zombieKind === 'brute'
                ? 145
                : isSpitter
                  ? 152
                  : 170;
          const spd =
            baseSpd *
            (p.slowTimer > 0 ? 0.55 : 1) *
            (doubleSpeedMut ? 1.35 : 1);
          p.aimAngle = Math.atan2(dy, dx);

          if (isSpitter) {
            // Keep mid-range and strafe gently
            if (dist > 310) {
              p.vx = (dx / Math.max(1, dist)) * spd;
              p.vy = (dy / Math.max(1, dist)) * spd;
            } else if (dist < 175) {
              p.vx = (-dx / Math.max(1, dist)) * spd * 0.78;
              p.vy = (-dy / Math.max(1, dist)) * spd * 0.78;
            } else {
              const strafeSign = (parseInt(p.id.slice(4), 10) || 0) % 2 === 0 ? 1 : -1;
              p.vx = (-dy / Math.max(1, dist)) * spd * 0.65 * strafeSign;
              p.vy = (dx / Math.max(1, dist)) * spd * 0.65 * strafeSign;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.walkPhase += dt * 11;

            p.botFireTimer = (p.botFireTimer ?? 1.2) - dt;
            if (p.botFireTimer <= 0 && dist <= 520) {
              p.botFireTimer = 2.05;
              const ang = p.aimAngle;
              this.projectiles.push({
                id: `pr-${++this.projCounter}`,
                ownerId: p.id,
                weapon: 'plasma',
                x: p.x + Math.cos(ang) * 20,
                y: p.y + Math.sin(ang) * 20,
                prevX: p.x,
                prevY: p.y,
                vx: Math.cos(ang) * 390,
                vy: Math.sin(ang) * 390,
                damage: 13,
                radius: 7,
                color: '#a3e635',
                glow: '#65a30d',
                life: 1.5,
                maxLife: 1.5,
                splashRadius: 0,
                knockback: 45,
              });
            }
          } else {
            if (dist > 10) {
              p.vx = (dx / dist) * spd;
              p.vy = (dy / dist) * spd;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              p.walkPhase += dt * (isBoss ? 8 : 13);
            }
            if (isBoss) {
              // Boss ranged 3-orb acid volley
              p.botFireTimer = (p.botFireTimer ?? 1.8) - dt;
              if (p.botFireTimer <= 0 && dist <= 620) {
                p.botFireTimer = 2.75;
                for (let s = -1; s <= 1; s++) {
                  const ang = p.aimAngle + s * 0.24;
                  this.projectiles.push({
                    id: `pr-${++this.projCounter}`,
                    ownerId: p.id,
                    weapon: 'plasma',
                    x: p.x + Math.cos(ang) * 28,
                    y: p.y + Math.sin(ang) * 28,
                    prevX: p.x,
                    prevY: p.y,
                    vx: Math.cos(ang) * 410,
                    vy: Math.sin(ang) * 410,
                    damage: 16,
                    radius: 8.5,
                    color: '#ef4444',
                    glow: '#f97316',
                    life: 1.65,
                    maxLife: 1.65,
                    splashRadius: 0,
                    knockback: 75,
                  });
                }
              }
              // Boss telegraphed slam ring
              p.abilityCooldown -= dt;
              if (p.abilityCooldown <= 0) {
                p.abilityCooldown = 4.5;
                this.meteors.push({
                  id: `boss-m-${++this.hazardCounter}`,
                  x: clamp(target.x, 80, ARENA_WIDTH - 80),
                  y: clamp(target.y, 80, ARENA_HEIGHT - 80),
                  radius: 96,
                  timer: 1.25,
                  maxTimer: 1.25,
                  ownerId: p.id,
                });
              }
            }
          }

          const rad = isBoss ? PLAYER_RADIUS * 1.45 : PLAYER_RADIUS;
          p.x = clamp(p.x, 22 + rad, ARENA_WIDTH - 22 - rad);
          p.y = clamp(p.y, 22 + rad, ARENA_HEIGHT - 22 - rad);
          for (const w of ARENA_WALLS) {
            const res = resolveCircleRect(p.x, p.y, rad, w.x, w.y, w.w, w.h);
            p.x = res.x;
            p.y = res.y;
          }
          for (const mw of this.movingWalls) {
            const res = resolveCircleRect(p.x, p.y, rad, mw.x, mw.y, mw.w, mw.h);
            p.x = res.x;
            p.y = res.y;
          }
          if (!isSpitter && dist <= rad + PLAYER_RADIUS + 8 && (this.fireCooldowns.get(p.id) || 0) <= 0) {
            this.fireCooldowns.set(p.id, isBoss ? 0.92 : 0.72);
            this.applyDamage(
              target,
              isBoss ? 30 : p.zombieKind === 'brute' ? 24 : p.zombieKind === 'sprinter' ? 11 : 14,
              p.id,
              'ability',
              target.x,
              target.y,
              p.x,
              p.y
            );
          }
        }
        return;
      }

      let input: InputPayload;
      if (p.id === this.localId) {
        input = localInput;
      } else if (p.isBot) {
        input = this.computeSmartBotInput(p, dt);
      } else {
        const remote = this.remoteInputs.get(p.id);
        const lastInputAt = this.remoteInputTimes.get(p.id) ?? 0;
        if (remote && performance.now() - lastInputAt <= 1500) {
          input = remote;
        } else {
          this.emptyRemoteInputBuf.moveX = 0;
          this.emptyRemoteInputBuf.moveY = 0;
          this.emptyRemoteInputBuf.firing = false;
          this.emptyRemoteInputBuf.dash = false;
          this.emptyRemoteInputBuf.reload = false;
          this.emptyRemoteInputBuf.throwGrenade = false;
          this.emptyRemoteInputBuf.useAbility = false;
          this.emptyRemoteInputBuf.useUlt = false;
          this.emptyRemoteInputBuf.aimAngle = p.aimAngle;
          this.emptyRemoteInputBuf.weapon = p.weapon;
          input = this.emptyRemoteInputBuf;
        }
      }

      if (
        this.matchMode !== 'gun_game' &&
        input.weapon !== p.weapon &&
        WEAPONS[input.weapon] &&
        p.unlockedWeapons.includes(input.weapon)
      ) {
        p.weapon = input.weapon;
        p.reloading = false;
        p.reloadProgress = 0;
        this.reloadTimers.delete(p.id);
      }

      p.aimAngle = input.aimAngle;

      // Active Ability & Ultimate
      if (input.useAbility && p.abilityCooldown <= 0) {
        this.triggerHeroAbility(p);
      }
      if (input.useUlt && p.ultCharge >= 100) {
        this.triggerHeroUlt(p);
      }

      // Dash
      if (input.dash && p.dashCooldown <= 0 && p.dashActiveTimer <= 0) {
        p.dashActiveTimer = DASH_DURATION;
        const cdMult = p.perks.includes('swift_dash') ? 0.65 : 1.0;
        p.dashCooldown = DASH_COOLDOWN * cdMult;
        const mLen = Math.hypot(input.moveX, input.moveY);
        p.dashAngle = mLen > 0.1 ? Math.atan2(input.moveY, input.moveX) : p.aimAngle;
        this.emitGameEvent({
          kind: 'dash',
          targetId: p.id,
          x: p.x,
          y: p.y,
          color: HEROES[p.heroId].color,
        });
      }

      // Throw Grenade
      if (input.throwGrenade && p.grenadeCooldown <= 0) {
        this.throwGrenade(p);
      }

      // Check Boost / Jump Pads (Space Station & Sky Fortress)
      if (p.boostTimer <= 0) {
        for (const pad of this.boostPads) {
          if (p.x >= pad.x && p.x <= pad.x + pad.w && p.y >= pad.y && p.y <= pad.y + pad.h) {
            p.boostTimer = pad.isJump ? 0.34 : 0.28;
            p.boostVx = pad.dirX * pad.force * (lowGravity ? 1.2 : 1);
            p.boostVy = pad.dirY * pad.force * (lowGravity ? 1.2 : 1);
            this.emitGameEvent({ kind: 'boost', targetId: p.id, x: p.x, y: p.y });
            break;
          }
        }
      }

      // Check Teleporter Portals (Cyber Facility)
      if (p.teleportCooldown <= 0 && this.teleporters.length > 0) {
        for (const tp of this.teleporters) {
          if (Math.hypot(p.x - tp.x, p.y - tp.y) <= tp.radius + 6) {
            const dest = this.teleporters.find((o) => o.id === tp.pairId);
            if (dest) {
              this.emitGameEvent({ kind: 'teleport', targetId: p.id, x: p.x, y: p.y, color: tp.color });
              p.x = dest.x;
              p.y = dest.y;
              p.teleportCooldown = 1.8;
              this.emitGameEvent({ kind: 'teleport', targetId: p.id, x: dest.x, y: dest.y, color: dest.color });
              break;
            }
          }
        }
      }

      // Movement velocity
      const hero = HEROES[p.heroId];
      if (p.boostTimer > 0) {
        p.boostTimer = Math.max(0, p.boostTimer - dt);
        p.vx = p.boostVx;
        p.vy = p.boostVy;
      } else if (p.dashActiveTimer > 0) {
        p.dashActiveTimer = Math.max(0, p.dashActiveTimer - dt);
        p.vx = Math.cos(p.dashAngle) * DASH_SPEED * (lowGravity ? 1.18 : 1);
        p.vy = Math.sin(p.dashAngle) * DASH_SPEED * (lowGravity ? 1.18 : 1);
      } else {
        const perkSpd = p.perks.includes('swift_dash') ? 1.12 : 1.0;
        const odSpd = overdrive ? 1.24 : 1.0;
        const gravSpd = lowGravity ? 1.28 : 1.0;
        const mutSpd = doubleSpeedMut ? 1.55 : 1.0;
        const stimSpd = p.stimTimer > 0 ? 1.32 : 1.0;
        const slowSpd = p.slowTimer > 0 ? 0.58 : 1.0;
        const botSpd = p.isBot ? BOT_DIFFICULTY_CONFIG[this.botDifficulty].speedMult : 1.0;
        const speed =
          BASE_PLAYER_SPEED * hero.speedBonus * perkSpd * odSpd * gravSpd * mutSpd * stimSpd * slowSpd * botSpd;
        const dirMult = mirrorControls && !p.isBot ? -1 : 1;
        p.vx = input.moveX * dirMult * speed;
        p.vy = input.moveY * dirMult * speed;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        const spawnIdx = Math.max(0, this.lobbyMembers.findIndex((m) => m.id === p.id));
        const sp = SPAWN_POINTS[spawnIdx % SPAWN_POINTS.length];
        p.x = sp.x;
        p.y = sp.y;
        p.vx = 0;
        p.vy = 0;
      }
      if (Math.hypot(p.vx, p.vy) > 20) p.walkPhase += dt * 15;

      p.x = clamp(p.x, 22 + PLAYER_RADIUS, ARENA_WIDTH - 22 - PLAYER_RADIUS);
      p.y = clamp(p.y, 22 + PLAYER_RADIUS, ARENA_HEIGHT - 22 - PLAYER_RADIUS);

      for (const w of ARENA_WALLS) {
        const res = resolveCircleRect(p.x, p.y, PLAYER_RADIUS, w.x, w.y, w.w, w.h);
        p.x = res.x;
        p.y = res.y;
      }
      for (const mw of this.movingWalls) {
        const res = resolveCircleRect(p.x, p.y, PLAYER_RADIUS, mw.x, mw.y, mw.w, mw.h);
        p.x = res.x;
        p.y = res.y;
      }
      for (const c of this.crates) {
        if (c.hp <= 0) continue;
        const hs = c.size / 2;
        const res = resolveCircleRect(p.x, p.y, PLAYER_RADIUS, c.x - hs, c.y - hs, c.size, c.size);
        p.x = res.x;
        p.y = res.y;
      }

      // Danger Zone electric damage
      const distFromZone = Math.hypot(p.x - this.zone.centerX, p.y - this.zone.centerY);
      p.outsideZone = this.zone.active && distFromZone > this.zone.radius;
      if (p.outsideZone && applyZoneTick) {
        const dmg = Math.round(this.zone.damagePerSec * 0.5);
        this.emitGameEvent({ kind: 'zone_damage', victimId: p.id, x: p.x, y: p.y, damage: dmg });
        p.hp = Math.max(0, p.hp - dmg);
        if (p.hp <= 0) this.handlePlayerDeath(p, p.lastDamagedBy, 'zone');
      }

      // Health Station Pod regen
      p.healingInPod = false;
      for (const pod of HEALTH_PODS) {
        if (Math.hypot(p.x - pod.x, p.y - pod.y) < pod.radius + 6 && p.hp < p.maxHp) {
          p.healingInPod = true;
          const mult = p.heroId === 'medic' ? 1.55 : 1.0;
          p.hp = Math.min(p.maxHp, p.hp + pod.healPerSec * mult * dt);
          if (
            this.particles.length < this.getMaxParticles() &&
            Math.random() < dt * (this.quality === 'low' ? 3 : 6)
          ) {
            this.particles.push({
              x: p.x + (Math.random() - 0.5) * 26,
              y: p.y + (Math.random() - 0.5) * 26,
              vx: 0,
              vy: -40 - Math.random() * 25,
              size: 5,
              color: '#6ee7b7',
              alpha: 0.9,
              life: 0.45,
              maxLife: 0.45,
              drag: 0.98,
              kind: 'heal',
            });
          }
        }
      }

      // Reload
      const spec = WEAPONS[p.weapon];
      if (input.reload && !p.reloading && p.ammo.mag[p.weapon] < spec.magSize && p.ammo.reserve[p.weapon] > 0) {
        this.startReload(p);
      }
      if (p.reloading) {
        const elapsed = (this.reloadTimers.get(p.id) || 0) + dt;
        this.reloadTimers.set(p.id, elapsed);
        p.reloadProgress = clamp(elapsed / spec.reloadTime, 0, 1);
        if (elapsed >= spec.reloadTime) {
          const needed = spec.magSize - p.ammo.mag[p.weapon];
          const taken = Math.min(needed, p.ammo.reserve[p.weapon]);
          p.ammo.mag[p.weapon] += taken;
          p.ammo.reserve[p.weapon] -= taken;
          p.reloading = false;
          p.reloadProgress = 0;
          this.reloadTimers.delete(p.id);
        }
      }

      // Fire
      if (input.firing && !p.reloading && (this.fireCooldowns.get(p.id) || 0) <= 0) {
        if (p.ammo.mag[p.weapon] > 0) {
          this.fireWeapon(p, overdrive);
        } else if (p.ammo.reserve[p.weapon] > 0) {
          this.startReload(p);
        } else if (this.matchMode === 'gun_game') {
          p.ammo.mag[p.weapon] = spec.magSize;
          p.ammo.reserve[p.weapon] = spec.reserveMax;
        } else {
          const alt = p.unlockedWeapons.find(
            (wid) => p.ammo.mag[wid] > 0 || p.ammo.reserve[wid] > 0
          );
          if (alt) {
            p.weapon = alt;
            if (p.id === this.localId) this.localWeapon = alt;
          }
        }
      }
    });

    // Pickups
    for (const pk of this.pickups) {
      if (!pk.active) {
        if (pk.isCrateDrop) continue;
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) pk.active = true;
        continue;
      }
      this.players.forEach((p) => {
        if (!p.alive || p.isZombie || !pk.active) return;
        if (Math.hypot(p.x - pk.x, p.y - pk.y) <= PLAYER_RADIUS + PICKUP_RADIUS) {
          let used = false;
          if (pk.type === 'health' && p.hp < p.maxHp) {
            p.hp = Math.min(p.maxHp, p.hp + 40);
            used = true;
          } else if (pk.type === 'shield' && p.shield < p.maxShield) {
            p.shield = Math.min(p.maxShield, p.shield + 40);
            used = true;
          } else if (pk.type === 'ammo') {
            p.ammo = createInitialAmmo();
            p.reloading = false;
            p.reloadProgress = 0;
            this.reloadTimers.delete(p.id);
            used = true;
          } else if (this.matchMode !== 'gun_game' && pk.type.startsWith('weapon_')) {
            const wid: WeaponId =
              pk.type === 'weapon_rocket'
                ? 'rocket'
                : pk.type === 'weapon_railgun'
                  ? 'railgun'
                  : pk.type === 'weapon_flamethrower'
                    ? 'flamethrower'
                    : 'lightning';
            if (!p.unlockedWeapons.includes(wid)) p.unlockedWeapons.push(wid);
            p.ammo.mag[wid] = WEAPONS[wid].magSize;
            p.ammo.reserve[wid] = WEAPONS[wid].reserveMax;
            p.weapon = wid;
            p.reloading = false;
            p.reloadProgress = 0;
            this.reloadTimers.delete(p.id);
            if (p.id === this.localId) this.localWeapon = wid;
            used = true;
          }
          if (used) {
            pk.active = false;
            pk.respawnTimer = pk.type.startsWith('weapon_')
              ? HEAVY_PICKUP_RESPAWN_SECONDS
              : PICKUP_RESPAWN_SECONDS;
            this.grantXp(p, 12);
            this.emitGameEvent({
              kind: 'pickup',
              pickupType: pk.type,
              targetId: p.id,
              x: pk.x,
              y: pk.y,
            });
          }
        }
      });
    }
    let pkWrite = 0;
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (!(pk.isCrateDrop && !pk.active)) this.pickups[pkWrite++] = pk;
    }
    this.pickups.length = pkWrite;

    // Supply Crates
    for (const c of this.crates) {
      if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
      if (c.hp <= 0) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) c.hp = c.maxHp;
      }
    }

    // Bouncing & Black-Hole Grenades
    let gWrite = 0;
    for (let i = 0; i < this.grenades.length; i++) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.rotation += (Math.hypot(g.vx, g.vy) * 0.02 + 2) * dt;
      g.vz -= 680 * dt;
      g.z += g.vz * dt;
      if (g.z < 0) {
        g.z = 0;
        if (Math.abs(g.vz) > 90) {
          g.vz = -g.vz * 0.52;
          g.vx *= 0.72;
          g.vy *= 0.72;
          this.emitGameEvent({ kind: 'grenade_bounce', x: g.x, y: g.y });
        } else {
          g.vz = 0;
          g.vx *= Math.pow(0.28, dt);
          g.vy *= Math.pow(0.28, dt);
        }
      }

      // Black-hole vortex suction
      if (g.isBlackHole && g.fuse < g.maxFuse * 0.85) {
        const owner = this.players.get(g.ownerId);
        this.players.forEach((p) => {
          if (!p.alive || p.id === g.ownerId) return;
          if (owner && !this.isEnemy(owner, p)) return;
          const dx = g.x - p.x;
          const dy = g.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 14 && dist < 210) {
            const pull = (1 - dist / 210) * 320 * dt;
            p.x = clamp(p.x + (dx / dist) * pull, 24, ARENA_WIDTH - 24);
            p.y = clamp(p.y + (dy / dist) * pull, 24, ARENA_HEIGHT - 24);
          }
        });
      }

      const prevX = g.x;
      const prevY = g.y;
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (g.x < 24 || g.x > ARENA_WIDTH - 24) {
        g.x = clamp(g.x, 24, ARENA_WIDTH - 24);
        g.vx = -g.vx * 0.65;
        this.emitGameEvent({ kind: 'grenade_bounce', x: g.x, y: g.y });
      }
      if (g.y < 24 || g.y > ARENA_HEIGHT - 24) {
        g.y = clamp(g.y, 24, ARENA_HEIGHT - 24);
        g.vy = -g.vy * 0.65;
        this.emitGameEvent({ kind: 'grenade_bounce', x: g.x, y: g.y });
      }

      for (const w of ARENA_WALLS) {
        if (circleIntersectsRect(g.x, g.y, g.radius, w.x, w.y, w.w, w.h)) {
          const hitX = circleIntersectsRect(g.x, prevY, g.radius, w.x, w.y, w.w, w.h);
          const hitY = circleIntersectsRect(prevX, g.y, g.radius, w.x, w.y, w.w, w.h);
          if (hitX) g.vx = -g.vx * 0.62;
          if (hitY) g.vy = -g.vy * 0.62;
          const res = resolveCircleRect(g.x, g.y, g.radius, w.x, w.y, w.w, w.h);
          g.x = res.x;
          g.y = res.y;
          this.emitGameEvent({ kind: 'grenade_bounce', x: g.x, y: g.y });
        }
      }
      for (const mw of this.movingWalls) {
        if (circleIntersectsRect(g.x, g.y, g.radius, mw.x, mw.y, mw.w, mw.h)) {
          const hitX = circleIntersectsRect(g.x, prevY, g.radius, mw.x, mw.y, mw.w, mw.h);
          const hitY = circleIntersectsRect(prevX, g.y, g.radius, mw.x, mw.y, mw.w, mw.h);
          if (hitX) g.vx = -g.vx * 0.62;
          if (hitY) g.vy = -g.vy * 0.62;
          const res = resolveCircleRect(g.x, g.y, g.radius, mw.x, mw.y, mw.w, mw.h);
          g.x = res.x;
          g.y = res.y;
          this.emitGameEvent({ kind: 'grenade_bounce', x: g.x, y: g.y });
        }
      }

      if (g.fuse <= 0) {
        this.triggerSplashExplosion(
          g.x,
          g.y,
          g.isBlackHole ? g.splashRadius * 1.25 : g.splashRadius,
          g.isBlackHole ? Math.round(g.damage * 1.15) : g.damage,
          g.ownerId,
          'grenade',
          g.isBlackHole ? '#a855f7' : '#fb7185'
        );
        continue;
      }
      this.grenades[gWrite++] = g;
    }
    this.grenades.length = gWrite;

    // Projectiles
    let pWrite = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      proj.prevX = proj.x;
      proj.prevY = proj.y;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;

      if (
        proj.weapon === 'rocket' &&
        this.quality !== 'low' &&
        this.particles.length < this.getMaxParticles() &&
        Math.random() < (this.quality === 'medium' ? 0.55 : 0.8)
      ) {
        const pang = Math.atan2(proj.vy, proj.vx);
        this.particles.push({
          x: proj.x - Math.cos(pang) * 14,
          y: proj.y - Math.sin(pang) * 14,
          vx: (Math.random() - 0.5) * 32,
          vy: (Math.random() - 0.5) * 32,
          size: 7 + Math.random() * 4,
          color: Math.random() < 0.35 ? '#fb923c' : '#cbd5e1',
          alpha: 0.65,
          life: 0.42,
          maxLife: 0.42,
          drag: 0.92,
          kind: 'smoke',
        });
      }

      let hit = false;
      const tryBounce = (nx: number, ny: number): boolean => {
        if ((proj.bouncesLeft || 0) > 0 && !proj.isFlame) {
          proj.bouncesLeft = (proj.bouncesLeft || 0) - 1;
          if (nx !== 0) proj.vx = -proj.vx;
          if (ny !== 0) proj.vy = -proj.vy;
          proj.x = proj.prevX + proj.vx * dt * 0.5;
          proj.y = proj.prevY + proj.vy * dt * 0.5;
          this.spawnBurst(proj.x, proj.y, proj.color, 3, 120, 'spark');
          return true;
        }
        return false;
      };

      if (proj.x < 18 || proj.x > ARENA_WIDTH - 18) {
        if (!tryBounce(1, 0)) hit = true;
      } else if (proj.y < 18 || proj.y > ARENA_HEIGHT - 18) {
        if (!tryBounce(0, 1)) hit = true;
      }

      if (!hit) {
        for (const w of ARENA_WALLS) {
          if (circleIntersectsRect(proj.x, proj.y, proj.radius, w.x, w.y, w.w, w.h)) {
            const hitX = circleIntersectsRect(proj.x, proj.prevY, proj.radius, w.x, w.y, w.w, w.h);
            const hitY = circleIntersectsRect(proj.prevX, proj.y, proj.radius, w.x, w.y, w.w, w.h);
            if (!tryBounce(hitX ? 1 : 0, hitY ? 1 : 0)) hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const mw of this.movingWalls) {
          if (circleIntersectsRect(proj.x, proj.y, proj.radius, mw.x, mw.y, mw.w, mw.h)) {
            if (!tryBounce(0, 1)) hit = true;
            break;
          }
        }
      }
      // Shield dome blocks enemy projectiles
      if (!hit && this.domes.length > 0) {
        const owner = this.players.get(proj.ownerId);
        for (const d of this.domes) {
          if (d.isHealField) continue;
          if (owner && (owner.id === d.ownerId || owner.team === d.team)) continue;
          if (Math.hypot(proj.x - d.x, proj.y - d.y) <= d.radius) {
            hit = true;
            this.spawnBurst(proj.x, proj.y, d.color, 4, 120, 'electric');
            break;
          }
        }
      }
      if (!hit) {
        for (const c of this.crates) {
          if (c.hp <= 0) continue;
          const hs = c.size / 2;
          if (circleIntersectsRect(proj.x, proj.y, proj.radius, c.x - hs, c.y - hs, c.size, c.size)) {
            this.damageCrate(c, proj.damage, proj.ownerId);
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        const shooter = this.players.get(proj.ownerId);
        for (const p of this.players.values()) {
          if (!p.alive || p.id === proj.ownerId) continue;
          if (shooter && !this.isEnemy(shooter, p)) continue;
          if (Math.hypot(proj.x - p.x, proj.y - p.y) <= PLAYER_RADIUS + proj.radius) {
            hit = true;
            if (proj.splashRadius <= 0) {
              if (shooter) shooter.shotsHit += 1;
              if (proj.isFlame) {
                p.burnTimer = 2.6;
                p.burnTickTimer = 0.35;
                p.burnOwnerId = proj.ownerId;
              }
              this.applyDamage(p, proj.damage, proj.ownerId, proj.weapon, proj.x, proj.y, shooter?.x, shooter?.y);
              const ang = Math.atan2(proj.vy, proj.vx);
              p.x = clamp(p.x + Math.cos(ang) * proj.knockback * 0.04, 22 + PLAYER_RADIUS, ARENA_WIDTH - 22 - PLAYER_RADIUS);
              p.y = clamp(p.y + Math.sin(ang) * proj.knockback * 0.04, 22 + PLAYER_RADIUS, ARENA_HEIGHT - 22 - PLAYER_RADIUS);
            }
            break;
          }
        }
      }

      if (hit || proj.life <= 0) {
        if (proj.splashRadius > 0) {
          this.triggerSplashExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.ownerId, proj.weapon, proj.color);
        } else if (hit) {
          this.spawnBurst(proj.x, proj.y, proj.color, proj.isFlame ? 2 : 4, 150, proj.isFlame ? 'fire' : 'spark');
        }
        continue;
      }

      this.projectiles[pWrite++] = proj;
    }
    this.projectiles.length = pWrite;
  }

  private damageCrate(c: SupplyCrate, dmg: number, ownerId?: string): void {
    c.hp -= dmg;
    c.hitFlash = 0.08;
    if (c.hp <= 0) {
      c.respawnTimer = CRATE_RESPAWN_SECONDS;
      if (ownerId) {
        const owner = this.players.get(ownerId);
        if (owner) this.grantXp(owner, 25);
      }
      this.emitGameEvent({ kind: 'crate_break', x: c.x, y: c.y });
      const roll = Math.random();
      const dropType: PickupType =
        roll < 0.24
          ? 'health'
          : roll < 0.44
          ? 'shield'
          : roll < 0.62
          ? 'ammo'
          : roll < 0.72
          ? 'weapon_flamethrower'
          : roll < 0.82
          ? 'weapon_lightning'
          : roll < 0.91
          ? 'weapon_rocket'
          : 'weapon_railgun';
      this.pickups.push({
        id: `drop-${Date.now()}-${Math.random()}`,
        type: dropType,
        x: c.x,
        y: c.y,
        active: true,
        respawnTimer: 0,
        bobPhase: 0,
        isCrateDrop: true,
      });
    }
  }

  private throwGrenade(p: PlayerState): void {
    p.grenadeCooldown = GRENADE_COOLDOWN;
    const boomMult = p.perks.includes('boom_radius') ? 1.35 : 1.0;
    const dmgMult = p.perks.includes('boom_radius') ? 1.2 : 1.0;
    const mx = p.x + Math.cos(p.aimAngle) * 26;
    const my = p.y + Math.sin(p.aimAngle) * 26;
    this.grenades.push({
      id: `gr-${++this.grenadeCounter}`,
      ownerId: p.id,
      x: mx,
      y: my,
      vx: Math.cos(p.aimAngle) * GRENADE_SPEED,
      vy: Math.sin(p.aimAngle) * GRENADE_SPEED,
      z: 14,
      vz: 245,
      fuse: GRENADE_FUSE,
      maxFuse: GRENADE_FUSE,
      rotation: 0,
      radius: 8,
      splashRadius: GRENADE_SPLASH * boomMult,
      damage: Math.round(GRENADE_DAMAGE * dmgMult),
      isBlackHole: this.activeMutator === 'black_hole',
    });
    this.emitGameEvent({ kind: 'grenade_throw', targetId: p.id, x: mx, y: my });
  }

  private startReload(p: PlayerState): void {
    p.reloading = true;
    p.reloadProgress = 0;
    this.reloadTimers.set(p.id, 0);
    if (p.id === this.localId) gameAudio.playReload();
  }

  private fireWeapon(p: PlayerState, overdrive: boolean): void {
    const spec = WEAPONS[p.weapon];
    p.ammo.mag[p.weapon] = Math.max(0, p.ammo.mag[p.weapon] - 1);
    p.shotsFired += spec.pellets;
    p.muzzleFlashTimer = 0.075;

    const rateMult =
      (p.perks.includes('rapid_fire') ? 0.78 : 1.0) *
      (overdrive ? 0.72 : 1.0) *
      (p.stimTimer > 0 ? 0.72 : 1.0);
    this.fireCooldowns.set(p.id, spec.fireRate * rateMult);

    const giant = this.activeChaos?.type === 'GIANT_BULLETS';
    const oneShot = this.activeMutator === 'one_shot';
    const dmgMult =
      (p.perks.includes('heavy_rounds') ? 1.18 : 1.0) *
      (p.perks.includes('boom_radius') && spec.splashRadius > 0 ? 1.2 : 1.0) *
      (p.comebackActive ? 1.25 : 1.0) *
      (giant ? 1.35 : 1.0) *
      (oneShot ? 4.5 : 1.0);
    const splashMult = p.perks.includes('boom_radius') ? 1.35 : 1.0;

    const muzzleDist = p.weapon === 'railgun' ? 38 : 30;
    const mx = p.x + Math.cos(p.aimAngle) * muzzleDist;
    const my = p.y + Math.sin(p.aimAngle) * muzzleDist;

    if (spec.isChain) {
      // Chain lightning: hit nearest enemy in cone and jump up to 2 nearby enemies
      const primary = Array.from(this.players.values())
        .filter((o) => {
          if (!o.alive || !this.isEnemy(p, o)) return false;
          const d = Math.hypot(o.x - mx, o.y - my);
          if (d > spec.range) return false;
          const diff = Math.abs(normalizeAngle(Math.atan2(o.y - my, o.x - mx) - p.aimAngle));
          return diff < 0.45;
        })
        .sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];

      if (primary) {
        p.shotsHit += 1;
        this.emitGameEvent({
          kind: 'beam',
          targetId: p.id,
          x: mx,
          y: my,
          x2: primary.x,
          y2: primary.y,
          color: spec.color,
          glow: spec.glow,
          jagged: true,
        });
        this.applyDamage(primary, Math.round(spec.damage * dmgMult), p.id, 'lightning', primary.x, primary.y, p.x, p.y);
        const hitIds = new Set<string>([primary.id]);
        let prev = primary;
        for (let jump = 0; jump < 2; jump++) {
          const next = Array.from(this.players.values())
            .filter(
              (o) => o.alive && this.isEnemy(p, o) && !hitIds.has(o.id) && Math.hypot(o.x - prev.x, o.y - prev.y) <= 210
            )
            .sort((a, b) => Math.hypot(a.x - prev.x, a.y - prev.y) - Math.hypot(b.x - prev.x, b.y - prev.y))[0];
          if (!next) break;
          hitIds.add(next.id);
          this.emitGameEvent({
            kind: 'beam',
            targetId: p.id,
            x: prev.x,
            y: prev.y,
            x2: next.x,
            y2: next.y,
            color: spec.color,
            glow: spec.glow,
            jagged: true,
          });
          this.applyDamage(next, Math.round(spec.damage * dmgMult * 0.72), p.id, 'lightning', next.x, next.y, prev.x, prev.y);
          prev = next;
        }
      } else {
        const endX = clamp(mx + Math.cos(p.aimAngle) * spec.range, 20, ARENA_WIDTH - 20);
        const endY = clamp(my + Math.sin(p.aimAngle) * spec.range, 20, ARENA_HEIGHT - 20);
        this.emitGameEvent({
          kind: 'beam',
          targetId: p.id,
          x: mx,
          y: my,
          x2: endX,
          y2: endY,
          color: spec.color,
          glow: spec.glow,
          jagged: true,
        });
      }
      this.emitGameEvent({ kind: 'shot', weapon: 'lightning', targetId: p.id, x: mx, y: my, color: spec.color });
    } else if (spec.isHitscan) {
      let endX = mx + Math.cos(p.aimAngle) * spec.range;
      let endY = my + Math.sin(p.aimAngle) * spec.range;
      const steps = 64;
      for (let i = 1; i <= steps; i++) {
        const tx = mx + (endX - mx) * (i / steps);
        const ty = my + (endY - my) * (i / steps);
        if (tx < 18 || tx > ARENA_WIDTH - 18 || ty < 18 || ty > ARENA_HEIGHT - 18) {
          endX = tx;
          endY = ty;
          break;
        }
        let blocked = false;
        for (const w of ARENA_WALLS) {
          if (tx >= w.x && tx <= w.x + w.w && ty >= w.y && ty <= w.y + w.h) {
            endX = tx;
            endY = ty;
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          for (const mw of this.movingWalls) {
            if (tx >= mw.x && tx <= mw.x + mw.w && ty >= mw.y && ty <= mw.y + mw.h) {
              endX = tx;
              endY = ty;
              blocked = true;
              break;
            }
          }
        }
        if (blocked) break;
      }

      this.players.forEach((other) => {
        if (!other.alive || !this.isEnemy(p, other)) return;
        const d = distPointToSegment(other.x, other.y, mx, my, endX, endY);
        if (d <= PLAYER_RADIUS + (giant ? 16 : 8)) {
          p.shotsHit += 1;
          this.applyDamage(other, Math.round(spec.damage * dmgMult), p.id, 'railgun', other.x, other.y, p.x, p.y);
        }
      });

      for (const c of this.crates) {
        if (c.hp <= 0) continue;
        if (distPointToSegment(c.x, c.y, mx, my, endX, endY) <= c.size * 0.65) {
          this.damageCrate(c, Math.round(spec.damage * dmgMult), p.id);
        }
      }

      this.emitGameEvent({ kind: 'shot', weapon: 'railgun', targetId: p.id, x: mx, y: my, color: spec.color });
      this.emitGameEvent({
        kind: 'beam',
        targetId: p.id,
        x: mx,
        y: my,
        x2: endX,
        y2: endY,
        color: spec.color,
        glow: spec.glow,
      });
    } else {
      const trailColor = this.getTrailColor(p, spec.color);
      const bouncesLeft = this.activeMutator === 'bouncing' && !spec.isFlame ? 3 : 0;
      for (let i = 0; i < spec.pellets; i++) {
        const spreadOffset = (Math.random() - 0.5) * spec.spread;
        const ang = p.aimAngle + spreadOffset;
        const life = spec.range / spec.projectileSpeed;
        this.projectiles.push({
          id: `pr-${++this.projCounter}`,
          ownerId: p.id,
          weapon: p.weapon,
          x: mx,
          y: my,
          prevX: mx,
          prevY: my,
          vx: Math.cos(ang) * spec.projectileSpeed,
          vy: Math.sin(ang) * spec.projectileSpeed,
          damage: Math.round(spec.damage * dmgMult),
          radius: spec.radius * (giant ? 2.15 : 1),
          color: spec.color,
          glow: spec.glow,
          life,
          maxLife: life,
          splashRadius: spec.splashRadius * splashMult,
          knockback: spec.knockback,
          bouncesLeft,
          trailColor,
          isFlame: spec.isFlame,
        });
      }
      this.emitGameEvent({ kind: 'shot', weapon: p.weapon, targetId: p.id, x: mx, y: my, color: spec.color });
    }

    if (p.id === this.localId) {
      this.shakeMag = Math.max(
        this.shakeMag,
        p.weapon === 'rocket' ? 8 : p.weapon === 'railgun' ? 7 : p.weapon === 'shotgun' ? 4.5 : p.weapon === 'plasma' ? 4 : p.weapon === 'lightning' ? 3 : 1.5
      );
    }

    if (p.ammo.mag[p.weapon] === 0 && p.ammo.reserve[p.weapon] > 0) this.startReload(p);
  }

  private triggerSplashExplosion(
    x: number,
    y: number,
    radius: number,
    damage: number,
    ownerId: string,
    weapon: WeaponId | 'grenade',
    color: string
  ): void {
    this.emitGameEvent({ kind: 'explosion', x, y, radius, color });
    const shooter = this.players.get(ownerId);

    this.players.forEach((p) => {
      if (!p.alive) return;
      if (p.id === ownerId && weapon !== 'grenade') return;
      if (shooter && p.id !== ownerId && !this.isEnemy(shooter, p)) return;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= radius + PLAYER_RADIUS) {
        const falloff = clamp(1 - d / (radius + PLAYER_RADIUS + 20), 0.42, 1);
        const finalDmg = Math.round(damage * falloff * (p.id === ownerId ? 0.45 : 1));
        if (shooter && p.id !== ownerId) shooter.shotsHit += 1;
        this.applyDamage(p, finalDmg, ownerId, weapon, p.x, p.y, x, y);
      }
    });

    for (const c of this.crates) {
      if (c.hp <= 0) continue;
      if (Math.hypot(c.x - x, c.y - y) <= radius + c.size * 0.6) {
        this.damageCrate(c, damage, ownerId);
      }
    }
  }

  private applyKillRewards(attacker: PlayerState, victim: PlayerState, weapon: string): void {
    if (!attacker.alive) return;
    if (attacker.perks.includes('soul_harvest')) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + 20);
      attacker.ultCharge = Math.min(100, attacker.ultCharge + 10);
    }
    // Every 5th kill in a row: heal, full shield and a big ult boost
    if (attacker.killStreak % 5 === 0) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + 40);
      attacker.shield = attacker.maxShield;
      attacker.ultCharge = Math.min(100, attacker.ultCharge + 35);
      this.emitGameEvent({
        kind: 'announcement',
        announcerType: 'RAMPAGE',
        title: `${attacker.killStreak} STREAK BONUS!`,
        subtitle: `${attacker.name}: HP + SHIELD + ULT`,
        color: '#4ade80',
      });
    }
    // 'ability' kills never chain again, so this cannot loop
    if (attacker.perks.includes('chain_lightning') && weapon !== 'ability' && this.matchMode !== 'gun_game') {
      const targets = Array.from(this.players.values())
        .filter((p) => p.alive && p.id !== attacker.id && this.isEnemy(attacker, p))
        .filter((p) => Math.hypot(p.x - victim.x, p.y - victim.y) <= 190)
        .slice(0, 3);
      for (const p of targets) {
        this.emitGameEvent({
          kind: 'beam',
          x: victim.x,
          y: victim.y,
          x2: p.x,
          y2: p.y,
          color: '#67e8f9',
          glow: '#06b6d4',
          jagged: true,
        });
        this.applyDamage(p, 30, attacker.id, 'ability', p.x, p.y, victim.x, victim.y);
      }
    }
  }

  private applyDamage(
    victim: PlayerState,
    amount: number,
    attackerId: string,
    weapon: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor' | 'ability' | 'burn',
    hx: number,
    hy: number,
    fromX?: number,
    fromY?: number
  ): void {
    if (!victim.alive || victim.spawnShieldTimer > 0) return;
    victim.hitFlashTimer = 0.1;
    if (attackerId !== 'lava' && attackerId !== 'meteor') victim.lastDamagedBy = attackerId;

    let remaining = amount;
    let hitShield = false;
    if (victim.shield > 0) {
      hitShield = true;
      const absorbed = Math.min(victim.shield, remaining);
      victim.shield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) victim.hp = Math.max(0, victim.hp - remaining);

    const attacker = this.players.get(attackerId);
    if (attacker && attacker.id !== victim.id) {
      attacker.damageDealt += amount;
      attacker.ultCharge = Math.min(100, attacker.ultCharge + Math.min(18, amount * 0.22));
      if (
        attacker.alive &&
        (attacker.perks.includes('vampire') || this.activeMutator === 'vampire_all')
      ) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.max(1, Math.round(amount * 0.22)));
      }
      // Pyro passive: Ignite Rounds apply short burn on weapon hits
      if (
        attacker.heroId === 'pyro' &&
        weapon !== 'burn' &&
        weapon !== 'zone' &&
        weapon !== 'lava' &&
        victim.alive &&
        victim.hp > 0
      ) {
        victim.burnTimer = Math.max(victim.burnTimer, 2.0);
        victim.burnOwnerId = attacker.id;
      }
    }

    this.emitGameEvent({
      kind: 'hit',
      x: hx,
      y: hy,
      fromX,
      fromY,
      damage: amount,
      isShield: hitShield && remaining === 0,
      killerId: attackerId,
      victimId: victim.id,
    });

    if (victim.hp <= 0) {
      this.handlePlayerDeath(victim, attackerId, weapon);
    }
  }

  private queueMatchWin(winnerId: string | null, winnerTeam: TeamId | null): void {
    if (this.slowMoTimer > 0 || this.phase !== 'PLAYING') return;
    this.pendingWinnerId = winnerId;
    this.pendingWinnerTeam = winnerTeam;
    this.slowMoTimer = 1.45;
  }

  private computeMatchAwards(): MatchAward[] {
    const list = Array.from(this.players.values()).filter((p) => !p.isZombie);
    if (list.length === 0) return [];
    const awards: MatchAward[] = [];
    const byMvp = [...list].sort(
      (a, b) =>
        b.kills * 100 + b.damageDealt * 0.4 + b.kothScore * 4 - b.deaths * 15 -
        (a.kills * 100 + a.damageDealt * 0.4 + a.kothScore * 4 - a.deaths * 15)
    )[0];
    awards.push({
      label: 'MVP',
      playerId: byMvp.id,
      playerName: byMvp.name,
      value: `${byMvp.kills}K · ${Math.round(byMvp.damageDealt)} DMG`,
      color: '#facc15',
    });
    const byKills = [...list].sort((a, b) => b.kills - a.kills)[0];
    awards.push({
      label: 'SLAYER',
      playerId: byKills.id,
      playerName: byKills.name,
      value: `${byKills.kills} KILLS`,
      color: '#fb7185',
    });
    const bySurv = [...list].sort((a, b) => a.deaths - b.deaths || b.survivalTime - a.survivalTime)[0];
    awards.push({
      label: 'SURVIVOR',
      playerId: bySurv.id,
      playerName: bySurv.name,
      value: `${bySurv.deaths} DEATHS`,
      color: '#34d399',
    });
    const byAcc = [...list]
      .filter((p) => p.shotsFired >= 4)
      .sort(
        (a, b) =>
          b.shotsHit / Math.max(1, b.shotsFired) - a.shotsHit / Math.max(1, a.shotsFired)
      )[0];
    if (byAcc) {
      awards.push({
        label: 'SHARPSHOOTER',
        playerId: byAcc.id,
        playerName: byAcc.name,
        value: `${Math.min(100, Math.round((byAcc.shotsHit / Math.max(1, byAcc.shotsFired)) * 100))}%`,
        color: '#38bdf8',
      });
    }
    return awards;
  }

  private finalizeMatchOver(winnerId: string | null, winnerTeam: TeamId | null): void {
    this.phase = 'GAME_OVER';
    this.winnerId = winnerId;
    this.winnerTeam = winnerTeam;
    this.matchAwards = this.computeMatchAwards();
    const lp = this.players.get(this.localId);
    const localWon =
      this.matchMode === 'tdm'
        ? lp?.team === winnerTeam
        : this.matchMode === 'zombie'
          ? this.zombieWave >= 5
          : winnerId === this.localId;
    gameAudio.playVictory(!!localWon);
    gameAudio.setMusicIntensity(0);

    if (!this.matchResultSent && lp && this.callbacks.onMatchEnd) {
      this.matchResultSent = true;
      this.callbacks.onMatchEnd({
        won: !!localWon,
        kills: lp.kills,
        deaths: lp.deaths,
        damageDealt: Math.round(lp.damageDealt),
        bestStreak: lp.bestStreak,
        heroId: lp.heroId,
        mode: this.matchMode,
        zombieWave: this.zombieWave,
        isRailgunKills: this.localRailgunKills,
        bossKills: this.localBossKills,
        abilitiesUsed: this.localAbilitiesUsed,
      });
    }
    this.emitHud();
  }

  private handlePlayerDeath(
    victim: PlayerState,
    attackerId: string | undefined,
    weapon: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor' | 'ability' | 'burn'
  ): void {
    victim.alive = false;
    victim.deaths += 1;
    victim.killStreak = 0;
    victim.recentKills = [];
    victim.reloading = false;
    victim.reloadProgress = 0;
    this.reloadTimers.delete(victim.id);
    victim.burnTimer = 0;

    if (this.matchMode === 'last_stand') {
      victim.eliminatedPermanent = true;
      victim.respawnTimer = 0;
    } else if (!victim.isZombie) {
      victim.respawnTimer = RESPAWN_SECONDS;
    }

    const attacker = attackerId ? this.players.get(attackerId) : undefined;
    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      attacker.killStreak += 1;
      if (attacker.killStreak > attacker.bestStreak) attacker.bestStreak = attacker.killStreak;
      attacker.ultCharge = Math.min(100, attacker.ultCharge + 24);
      this.applyKillRewards(attacker, victim, weapon);
      attacker.recentKills = attacker.recentKills.filter((t) => this.time - t < 7.5);
      attacker.recentKills.push(this.time);
      this.grantXp(attacker, victim.zombieKind === 'boss' ? 180 : victim.isZombie ? 38 : 65);
      if (attacker.id === this.localId && weapon === 'railgun') this.localRailgunKills += 1;
      if (victim.zombieKind === 'boss') {
        if (attacker.id === this.localId) this.localBossKills += 1;
        this.emitGameEvent({ kind: 'explosion', x: victim.x, y: victim.y, radius: 135, color: '#ef4444' });
        this.pickups.push({
          id: `boss-pk-${++this.hazardCounter}`,
          type: Math.random() < 0.5 ? 'weapon_rocket' : 'health',
          x: victim.x,
          y: victim.y,
          active: true,
          respawnTimer: 0,
          bobPhase: 0,
          isCrateDrop: true,
        });
      }

      if (this.matchMode === 'tdm' && !victim.isZombie) {
        this.teamKills[attacker.team] += 1;
      }

      if (this.matchMode === 'gun_game' && !victim.isZombie) {
        attacker.gunGameTier += 1;
        if (attacker.gunGameTier >= GUN_GAME_LADDER.length) {
          this.queueMatchWin(attacker.id, attacker.team);
        } else {
          const nextW = GUN_GAME_LADDER[attacker.gunGameTier];
          attacker.weapon = nextW;
          attacker.unlockedWeapons = [nextW];
          attacker.ammo.mag[nextW] = WEAPONS[nextW].magSize;
          attacker.ammo.reserve[nextW] = WEAPONS[nextW].reserveMax;
          attacker.reloading = false;
          attacker.reloadProgress = 0;
          this.reloadTimers.delete(attacker.id);
          if (attacker.id === this.localId) this.localWeapon = nextW;
        }
      }

      if (!victim.isZombie) {
        let announce: { type: AnnouncerType; title: string; color: string } | null = null;
        if (!this.firstBloodClaimed) {
          this.firstBloodClaimed = true;
          announce = { type: 'FIRST_BLOOD', title: 'FIRST BLOOD!', color: '#fb7185' };
        } else if (attacker.killStreak >= 9) {
          announce = { type: 'GODLIKE', title: 'GODLIKE!', color: '#facc15' };
        } else if (attacker.killStreak >= 7) {
          announce = { type: 'UNSTOPPABLE', title: 'UNSTOPPABLE!', color: '#ec4899' };
        } else if (attacker.killStreak >= 5) {
          announce = { type: 'RAMPAGE', title: 'RAMPAGE!', color: '#f97316' };
        } else if (attacker.killStreak === 3) {
          announce = { type: 'KILLING_SPREE', title: 'KILLING SPREE!', color: '#38bdf8' };
        } else if (attacker.recentKills.length === 3) {
          announce = { type: 'TRIPLE_KILL', title: 'TRIPLE KILL!', color: '#c084fc' };
        } else if (attacker.recentKills.length === 2) {
          announce = { type: 'DOUBLE_KILL', title: 'DOUBLE KILL!', color: '#fbbf24' };
        }

        if (announce) {
          this.emitGameEvent({
            kind: 'announcement',
            announcerType: announce.type,
            title: announce.title,
            subtitle: attacker.name,
            color: announce.color,
          });
        }
      }
    }

    const hazardName =
      weapon === 'zone'
        ? 'Danger Zone'
        : weapon === 'lava'
        ? 'Lava Pool'
        : weapon === 'meteor'
        ? 'Meteor'
        : weapon === 'burn'
        ? 'Burn'
        : 'Hazard';

    this.emitGameEvent({
      kind: 'kill',
      x: victim.x,
      y: victim.y,
      weapon,
      killerId: attacker?.id,
      killerName: attacker?.name || hazardName,
      killerColor: attacker ? HEROES[attacker.heroId].color : '#fb7185',
      killEffectId: attacker?.killEffectId || 'default',
      victimId: victim.id,
      victimName: victim.name,
      victimColor: victim.isZombie ? '#84cc16' : HEROES[victim.heroId].color,
    });

    // Check mode-specific win conditions
    if (this.phase === 'PLAYING' && this.slowMoTimer <= 0) {
      if (this.matchMode === 'ffa' && attacker && attacker.kills >= WIN_KILLS) {
        this.queueMatchWin(attacker.id, attacker.team);
      } else if (
        this.matchMode === 'tdm' &&
        (this.teamKills[0] >= TDM_WIN_KILLS || this.teamKills[1] >= TDM_WIN_KILLS)
      ) {
        const winTeam: TeamId = this.teamKills[0] >= TDM_WIN_KILLS ? 0 : 1;
        this.queueMatchWin(attacker?.id || null, winTeam);
      } else if (this.matchMode === 'last_stand') {
        const survivors = Array.from(this.players.values()).filter((p) => p.alive);
        if (survivors.length <= 1) {
          this.queueMatchWin(survivors[0]?.id || null, survivors[0]?.team ?? null);
        }
      } else if (this.matchMode === 'zombie' && victim.id === this.localId) {
        this.queueMatchWin(null, 1);
      }
    }
  }

  private respawnPlayer(p: PlayerState): void {
    let bestSp = SPAWN_POINTS[0];
    let bestScore = -Infinity;
    for (const sp of SPAWN_POINTS) {
      let minDist = Infinity;
      this.players.forEach((other) => {
        if (other.id === p.id || !other.alive) return;
        const d = Math.hypot(other.x - sp.x, other.y - sp.y);
        if (d < minDist) minDist = d;
      });
      const inZoneBonus =
        Math.hypot(sp.x - this.zone.centerX, sp.y - this.zone.centerY) <= this.zone.radius ? 600 : 0;
      const score = minDist + inZoneBonus;
      if (score > bestScore) {
        bestScore = score;
        bestSp = sp;
      }
    }

    p.x = bestSp.x;
    p.y = bestSp.y;
    p.vx = 0;
    p.vy = 0;
    p.hp = p.maxHp;
    p.shield = Math.round(p.maxShield * 0.4);
    p.alive = true;
    p.respawnTimer = 0;
    p.spawnShieldTimer = SPAWN_SHIELD_SECONDS;
    p.ammo = createInitialAmmo();
    p.reloading = false;
    p.reloadProgress = 0;
    p.outsideZone = false;
    p.boostTimer = 0;
    p.burnTimer = 0;
    p.slowTimer = 0;
    p.cloakTimer = 0;
    this.reloadTimers.delete(p.id);
    this.spawnBurst(p.x, p.y, HEROES[p.heroId].color, 14, 180, 'spark');
  }

  private computeSmartBotInput(bot: PlayerState, dt: number): InputPayload {
    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    const persona = bot.botPersonality || 'balanced';
    bot.botDecisionTimer = (bot.botDecisionTimer || 0) - dt;
    bot.botFireTimer = (bot.botFireTimer || 0) - dt;
    bot.botGrenadeTimer = (bot.botGrenadeTimer || 0) - dt;
    bot.botAbilityTimer = (bot.botAbilityTimer || 0) - dt;

    if (bot.botDecisionTimer <= 0) {
      bot.botDecisionTimer = 0.65 + Math.random() * 0.85;
      bot.botStrafeDir = Math.random() < 0.5 ? -1 : 1;
      if (this.matchMode !== 'gun_game' && Math.random() < 0.25) {
        bot.weapon =
          bot.unlockedWeapons[Math.floor(Math.random() * bot.unlockedWeapons.length)] || 'rifle';
      }
    }

    let target: PlayerState | null = null;
    let targetDist = Infinity;
    this.players.forEach((p) => {
      if (!p.alive || !this.isEnemy(bot, p)) return;
      const d = Math.hypot(p.x - bot.x, p.y - bot.y);
      if (d < targetDist) {
        targetDist = d;
        target = p;
      }
    });

    let mx = 0;
    let my = 0;
    let aimAngle = bot.aimAngle;
    let firing = false;
    let dash = false;
    let throwGrenade = false;
    let useAbility = false;
    let useUlt = false;

    const dangerLava = this.lavaPools.find(
      (lp) => lp.phase !== 'idle' && Math.hypot(lp.x - bot.x, lp.y - bot.y) < lp.radius + 36
    );
    const dangerMeteor = this.meteors.find(
      (m) => Math.hypot(m.x - bot.x, m.y - bot.y) < m.radius + 30
    );
    const distToZone = Math.hypot(bot.x - this.zone.centerX, bot.y - this.zone.centerY);

    if (dangerMeteor) {
      const ang = Math.atan2(bot.y - dangerMeteor.y, bot.x - dangerMeteor.x);
      mx = Math.cos(ang);
      my = Math.sin(ang);
      dash = true;
    } else if (dangerLava) {
      const ang = Math.atan2(bot.y - dangerLava.y, bot.x - dangerLava.x);
      mx = Math.cos(ang);
      my = Math.sin(ang);
    } else if (this.zone.active && distToZone > this.zone.radius - 45) {
      const ang = Math.atan2(this.zone.centerY - bot.y, this.zone.centerX - bot.x);
      mx = Math.cos(ang);
      my = Math.sin(ang);
      dash = distToZone > this.zone.radius;
    } else if (this.matchMode === 'koth' && this.kothZone && Math.hypot(this.kothZone.x - bot.x, this.kothZone.y - bot.y) > this.kothZone.radius * 0.7) {
      const ang = Math.atan2(this.kothZone.y - bot.y, this.kothZone.x - bot.x);
      mx = Math.cos(ang);
      my = Math.sin(ang);
    } else if (bot.hp < bot.maxHp * 0.45) {
      const healthPk = this.pickups.find(
        (pk) => pk.active && (pk.type === 'health' || pk.type === 'shield') && Math.hypot(pk.x - bot.x, pk.y - bot.y) < 340
      );
      if (healthPk) {
        const ang = Math.atan2(healthPk.y - bot.y, healthPk.x - bot.x);
        mx = Math.cos(ang);
        my = Math.sin(ang);
      } else {
        let bestPod = HEALTH_PODS[0];
        let bestD = Infinity;
        for (const pod of HEALTH_PODS) {
          const d = Math.hypot(pod.x - bot.x, pod.y - bot.y);
          if (d < bestD) {
            bestD = d;
            bestPod = pod;
          }
        }
        if (bestD > 20) {
          mx = (bestPod.x - bot.x) / bestD;
          my = (bestPod.y - bot.y) / bestD;
        }
      }
      if (targetDist < 260) dash = true;
    } else if (target) {
      const t = target as PlayerState;
      const dir = Math.atan2(t.y - bot.y, t.x - bot.x);
      const strafe = bot.botStrafeDir || 1;
      const ideal =
        persona === 'rusher'
          ? 145
          : persona === 'sniper'
            ? 410
            : persona === 'brawler'
              ? 210
              : bot.weapon === 'shotgun' || bot.weapon === 'flamethrower'
                ? 155
                : bot.weapon === 'railgun'
                  ? 410
                  : 270;
      const approach = targetDist > ideal + 60 ? 0.85 : targetDist < ideal - 60 ? -0.55 : 0;
      mx = Math.cos(dir) * approach + Math.cos(dir + Math.PI / 2) * strafe * 0.72;
      my = Math.sin(dir) * approach + Math.sin(dir + Math.PI / 2) * strafe * 0.72;
    }

    if (target) {
      const t = target as PlayerState;
      const dir = Math.atan2(t.y - bot.y, t.x - bot.x);
      aimAngle = dir + (Math.random() - 0.5) * diffCfg.aimError;
      let blocked = false;
      for (const w of ARENA_WALLS) {
        if (segmentIntersectsRect(bot.x, bot.y, t.x, t.y, w.x, w.y, w.w, w.h)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        for (const mw of this.movingWalls) {
          if (segmentIntersectsRect(bot.x, bot.y, t.x, t.y, mw.x, mw.y, mw.w, mw.h)) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked && targetDist < 590 && (bot.botFireTimer || 0) <= 0) {
        firing = true;
        if (Math.random() < 0.25) bot.botFireTimer = 0.08 * diffCfg.fireDelayMult;
      }
      if (targetDist > 150 && targetDist < 420 && bot.grenadeCooldown <= 0 && (bot.botGrenadeTimer || 0) <= 0) {
        throwGrenade = true;
        bot.botGrenadeTimer = 7 + Math.random() * 5;
      }
      if (bot.abilityCooldown <= 0 && (bot.botAbilityTimer || 0) <= 0 && targetDist < 360) {
        useAbility = true;
        bot.botAbilityTimer = 6 + Math.random() * 5;
      }
      if (bot.ultCharge >= 100 && targetDist < 420 && Math.random() < 0.25) {
        useUlt = true;
      }
    }

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    return {
      moveX: mx,
      moveY: my,
      aimAngle,
      firing,
      dash,
      reload: false,
      throwGrenade,
      useAbility,
      useUlt,
      weapon: bot.weapon,
      seq: 0,
    };
  }

  private buildSnapshot(): WorldSnapshot {
    return {
      tick: this.tick,
      phase: this.phase,
      mapId: this.mapId,
      matchMode: this.matchMode,
      mutator: this.activeMutator,
      winnerId: this.winnerId,
      winnerTeam: this.winnerTeam,
      teamKills: [this.teamKills[0], this.teamKills[1]],
      kothZone: this.kothZone ? { ...this.kothZone } : null,
      zombieWave: this.zombieWave,
      matchTime: this.matchTime,
      zone: { ...this.zone },
      activeChaos: this.activeChaos ? { ...this.activeChaos } : null,
      lavaPools: this.lavaPools.map((p) => ({ id: p.id, phase: p.phase, timer: p.timer })),
      movingWalls: this.movingWalls.map((w) => ({ id: w.id, x: Math.round(w.x), y: Math.round(w.y) })),
      domes: [...this.domes],
      meteors: [...this.meteors],
      supplyDrops: [...this.supplyDrops],
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        heroId: p.heroId,
        isHost: p.isHost,
        isBot: p.isBot,
        isZombie: p.isZombie,
        deviceType: p.deviceType,
        team: p.team,
        skinId: p.skinId,
        trailId: p.trailId,
        killEffectId: p.killEffectId,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        aimAngle: Math.round(p.aimAngle * 100) / 100,
        hp: Math.round(p.hp),
        maxHp: p.maxHp,
        shield: Math.round(p.shield),
        maxShield: p.maxShield,
        kills: p.kills,
        deaths: p.deaths,
        damageDealt: Math.round(p.damageDealt),
        shotsFired: p.shotsFired,
        shotsHit: p.shotsHit,
        kothScore: p.kothScore,
        gunGameTier: p.gunGameTier,
        xp: p.xp,
        nextLevelXp: p.nextLevelXp,
        level: p.level,
        perks: [...p.perks],
        pendingPerkChoices: [...p.pendingPerkChoices],
        alive: p.alive,
        eliminatedPermanent: p.eliminatedPermanent,
        respawnTimer: Math.round(p.respawnTimer * 10) / 10,
        spawnShieldTimer: Math.round(p.spawnShieldTimer * 10) / 10,
        weapon: p.weapon,
        unlockedWeapons: [...p.unlockedWeapons],
        mag: { ...p.ammo.mag },
        reserve: { ...p.ammo.reserve },
        reloading: p.reloading,
        reloadProgress: Math.round(p.reloadProgress * 100) / 100,
        dashCooldown: Math.round(p.dashCooldown * 10) / 10,
        dashActiveTimer: p.dashActiveTimer,
        abilityCooldown: Math.round(p.abilityCooldown * 10) / 10,
        abilityMaxCooldown: p.abilityMaxCooldown,
        ultCharge: Math.round(p.ultCharge),
        cloakTimer: Math.round(p.cloakTimer * 10) / 10,
        burnTimer: Math.round(p.burnTimer * 10) / 10,
        slowTimer: Math.round(p.slowTimer * 10) / 10,
        stimTimer: Math.round(p.stimTimer * 10) / 10,
        comebackActive: p.comebackActive,
        grenadeCooldown: Math.round(p.grenadeCooldown * 10) / 10,
        hitFlashTimer: p.hitFlashTimer,
        healingInPod: !!p.healingInPod,
        outsideZone: !!p.outsideZone,
        activeEmote: p.activeEmote ? { ...p.activeEmote } : null,
        killStreak: p.killStreak,
        bestStreak: p.bestStreak,
        survivalTime: Math.round(p.survivalTime),
      })),
      projectiles: this.projectiles.map((pr) => ({
        id: pr.id,
        ownerId: pr.ownerId,
        weapon: pr.weapon,
        x: Math.round(pr.x),
        y: Math.round(pr.y),
        vx: Math.round(pr.vx),
        vy: Math.round(pr.vy),
        radius: pr.radius,
        color: pr.color,
        glow: pr.glow,
        life: pr.life,
        maxLife: pr.maxLife,
        splashRadius: pr.splashRadius,
        trailColor: pr.trailColor,
        isFlame: pr.isFlame,
      })),
      grenades: this.grenades.map((g) => ({
        id: g.id,
        ownerId: g.ownerId,
        x: Math.round(g.x),
        y: Math.round(g.y),
        z: Math.round(g.z),
        fuse: Math.round(g.fuse * 100) / 100,
        maxFuse: g.maxFuse,
        rotation: Math.round(g.rotation * 10) / 10,
        isBlackHole: g.isBlackHole,
      })),
      pickups: this.pickups.map((pk) => ({
        id: pk.id,
        type: pk.type,
        x: pk.x,
        y: pk.y,
        active: pk.active,
      })),
      crates: this.crates.map((c) => ({ id: c.id, hp: c.hp, hitFlash: c.hitFlash })),
    };
  }

  private updateParticles(dt: number): void {
    const dragPow = dt * 60;
    let write = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) continue;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const damp = Math.pow(pt.drag, dragPow);
      pt.vx *= damp;
      pt.vy *= damp;
      this.particles[write++] = pt;
    }
    this.particles.length = write;
  }

  private updateBeams(dt: number): void {
    let write = 0;
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life > 0) this.beams[write++] = b;
    }
    this.beams.length = write;
  }

  private updateFloatingTexts(dt: number): void {
    let write = 0;
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) continue;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      this.floatingTexts[write++] = ft;
    }
    this.floatingTexts.length = write;
  }

  private render(): void {
    const effShake = this.shakeMag * this.shakeScale;
    const shakeX = effShake > 0.2 ? (Math.random() - 0.5) * effShake * 2 : 0;
    const shakeY = effShake > 0.2 ? (Math.random() - 0.5) * effShake * 2 : 0;
    const lp = this.players.get(this.localId);

    this.playerListCache.length = 0;
    this.players.forEach((p) => {
      this.playerListCache.push(p);
    });

    const rs = this.renderState;
    rs.mapId = this.mapId;
    rs.matchMode = this.matchMode;
    rs.activeMutator = this.activeMutator;
    rs.quality = this.quality;
    rs.players = this.playerListCache;
    rs.localId = this.localId;
    rs.projectiles = this.projectiles;
    rs.grenades = this.grenades;
    rs.beams = this.beams;
    rs.pickups = this.pickups;
    rs.crates = this.crates;
    rs.lavaPools = this.lavaPools;
    rs.boostPads = this.boostPads;
    rs.teleporters = this.teleporters;
    rs.movingWalls = this.movingWalls;
    rs.domes = this.domes;
    rs.kothZone = this.kothZone;
    rs.zombieWave = this.zombieWave;
    rs.meteors = this.meteors;
    rs.supplyDrops = this.supplyDrops;
    rs.activeChaos = this.activeChaos;
    rs.particles = this.particles;
    rs.floatingTexts = this.floatingTexts;
    rs.zone = this.zone;
    rs.time = this.time;
    rs.cameraX = this.cameraX;
    rs.cameraY = this.cameraY;
    rs.zoom = this.zoom;
    rs.shakeX = shakeX;
    rs.shakeY = shakeY;
    rs.autoAimTargetId = this.phase === 'PLAYING' ? this.autoAimTargetId : null;
    rs.damageFlash = this.damageFlash;
    rs.outsideZone = this.phase === 'PLAYING' && !!lp?.alive && !!lp?.outsideZone;
    rs.hitMarkerTimer = this.hitMarkerTimer;
    rs.hitMarkerKill = this.hitMarkerKill;
    rs.dirDamage = this.dirDamage;
    rs.safeLeft = this.safeLeft;
    rs.safeTop = this.safeTop;
    rs.replaying = this.replaying;

    this.renderer.render(this.ctx, this.viewWidth, this.viewHeight, rs);
  }

  private emitHud(): void {
    const lp = this.players.get(this.localId);
    const w = lp?.weapon || this.localWeapon;
    const wSpec = WEAPONS[w];
    let zombiesRemaining = this.zombieSpawnQueue;
    let activeBoss: PlayerState | null = null;
    const playersSorted = Array.from(this.players.values())
      .filter((p) => {
        if (p.isZombie) {
          if (p.alive) {
            zombiesRemaining += 1;
            if (p.zombieKind === 'boss') activeBoss = p;
          }
          return false;
        }
        return true;
      })
      .map((p) => {
        const accuracy = p.shotsFired > 0 ? Math.min(100, Math.round((p.shotsHit / p.shotsFired) * 100)) : 0;
        const mvpScore = Math.max(
          0,
          p.kills * 100 + Math.round(p.damageDealt * 0.4) + p.kothScore * 4 - p.deaths * 15
        );
        if (!this.skinColorCache) {
          this.skinColorCache = {};
          for (const s of HERO_SKINS) this.skinColorCache[s.id] = s.color;
        }
        const skinColor =
          p.skinId && p.skinId !== 'default' ? this.skinColorCache[p.skinId] : undefined;
        return {
          id: p.id,
          name: p.name,
          heroId: p.heroId,
          color: skinColor || HEROES[p.heroId].color,
          team: p.team,
          skinId: p.skinId,
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          shield: Math.round(p.shield),
          maxShield: p.maxShield,
          kills: p.kills,
          deaths: p.deaths,
          damageDealt: Math.round(p.damageDealt),
          kothScore: p.kothScore,
          gunGameTier: p.gunGameTier,
          accuracy,
          level: p.level,
          mvpScore,
          bestStreak: p.bestStreak,
          survivalTime: Math.round(p.survivalTime),
          alive: p.alive,
          eliminatedPermanent: p.eliminatedPermanent,
          respawnTimer: Math.max(0, p.respawnTimer),
          isHost: p.isHost,
          isBot: p.isBot,
          deviceType: p.deviceType,
          outsideZone: p.outsideZone,
          comebackActive: p.comebackActive,
        };
      })
      .sort((a, b) =>
        this.matchMode === 'koth'
          ? b.kothScore - a.kothScore || b.kills - a.kills
          : this.matchMode === 'gun_game'
            ? b.gunGameTier - a.gunGameTier || b.kills - a.kills
            : b.kills - a.kills || b.mvpScore - a.mvpScore || a.deaths - b.deaths
      );

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mapId: this.mapId,
      matchMode: this.matchMode,
      mutator: this.activeMutator,
      localId: this.localId,
      roomCode: this.roomCode,
      role: this.role,
      winnerId: this.winnerId,
      winnerTeam: this.winnerTeam,
      teamKills: [this.teamKills[0], this.teamKills[1]],
      kothOwnerTeam: this.kothZone?.ownerTeam ?? null,
      kothContested: !!this.kothZone?.contested,
      zombieWave: this.zombieWave,
      zombiesRemaining,
      bossName: activeBoss ? (activeBoss as PlayerState).name : undefined,
      bossHp: activeBoss ? Math.max(0, Math.round((activeBoss as PlayerState).hp)) : undefined,
      bossMaxHp: activeBoss ? (activeBoss as PlayerState).maxHp : undefined,
      matchTime: this.matchTime,
      matchAwards: this.matchAwards,
      hasReplay: this.replayBuffer.length >= 4,
      replaying: this.replaying,
      players: playersSorted,
      localHeroId: lp?.heroId || this.localHeroId,
      localWeapon: w,
      localUnlockedWeapons: lp?.unlockedWeapons?.length ? [...lp.unlockedWeapons] : [...BASE_WEAPON_ORDER],
      localMag: lp?.ammo.mag[w] ?? wSpec.magSize,
      localMagMax: wSpec.magSize,
      localReserve: lp?.ammo.reserve[w] ?? wSpec.reserveMax,
      localReloading: lp?.reloading ?? false,
      localReloadProgress: lp?.reloadProgress ?? 0,
      localDashCooldown: lp?.dashCooldown ?? 0,
      localDashMaxCooldown: DASH_COOLDOWN * (lp?.perks.includes('swift_dash') ? 0.65 : 1),
      localAbilityCooldown: lp?.abilityCooldown ?? 0,
      localAbilityMaxCooldown: lp?.abilityMaxCooldown ?? HEROES[lp?.heroId || this.localHeroId].abilityCooldown,
      localUltCharge: Math.round(lp?.ultCharge ?? 0),
      localGrenadeCooldown: lp?.grenadeCooldown ?? 0,
      localGrenadeMaxCooldown: GRENADE_COOLDOWN,
      localComebackActive: !!lp?.comebackActive,
      localHp: Math.round(lp?.hp ?? 100),
      localMaxHp: lp?.maxHp ?? 100,
      localShield: Math.round(lp?.shield ?? 0),
      localMaxShield: lp?.maxShield ?? 50,
      localXp: lp?.xp ?? 0,
      localNextLevelXp: lp?.nextLevelXp ?? getLevelXpRequired(1),
      localLevel: lp?.level ?? 1,
      localPerks: lp?.perks ? [...lp.perks] : [],
      localPendingPerkChoices: lp?.pendingPerkChoices ? [...lp.pendingPerkChoices] : [],
      localAlive: lp?.alive ?? true,
      localRespawnTimer: Math.max(0, lp?.respawnTimer ?? 0),
      localKills: lp?.kills ?? 0,
      localOutsideZone: !!lp?.outsideZone,
      zoneRadius: Math.round(this.zone.radius),
      zoneStage: this.zone.stage,
      activeChaos: this.activeChaos ? { ...this.activeChaos } : null,
      announcement: this.announcement,
      killFeed: [...this.killFeed],
    });
  }
}
