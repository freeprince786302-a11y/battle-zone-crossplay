import { gameAudio } from './audio';
import { getLogicalRect, getLogicalViewport, toLogical } from './viewport';
import {
  ARENA_HEIGHT,
  ARENA_WALLS,
  ARENA_WIDTH,
  AUTO_AIM_HALF_ANGLE,
  AUTO_AIM_RANGE,
  BASE_PLAYER_SPEED,
  BASE_WEAPON_ORDER,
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
  HEALTH_PODS,
  HEAVY_PICKUP_RESPAWN_SECONDS,
  HEROES,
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
  WEAPONS,
  WIN_KILLS,
  createBoostPads,
  createInitialAmmo,
  createInitialCrates,
  createInitialLavaPools,
  createInitialPickups,
  createInitialZone,
  getLevelXpRequired,
} from './constants';
import { NetworkManager } from './network';
import { ArenaRenderer, RenderState } from './renderer';
import {
  ActiveChaosEvent,
  AnnouncementBanner,
  AnnouncerType,
  BeamEffect,
  BoostPad,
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
  KillFeedEntry,
  LavaPool,
  LobbyMember,
  MapId,
  MeteorTelegraph,
  NetMessage,
  NetworkRole,
  Particle,
  PerkId,
  Pickup,
  PickupType,
  PlayerState,
  Projectile,
  SupplyCrate,
  SupplyDropTelegraph,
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

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLobbyUpdate: (
    members: LobbyMember[],
    phase: GamePhase,
    roomCode: string,
    role: NetworkRole,
    mapId: MapId
  ) => void;
  onConnectionStatus: (status: string, error?: string) => void;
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
  public mapId: MapId = 'neon';

  private localName = 'Soldier';
  private localHeroId: HeroId = 'commando';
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

  // Juice
  private cameraX = ARENA_WIDTH / 2;
  private cameraY = ARENA_HEIGHT / 2;
  private shakeMag = 0;
  private damageFlash = 0;
  private hitMarkerTimer = 0;
  private hitMarkerKill = false;
  private dirDamage: DirectionalDamage[] = [];
  private autoAimTargetId: string | null = null;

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
    weapon: 'rifle',
    seq: 0,
  };
  private renderState: RenderState = {
    mapId: 'neon',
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
            deviceType: this.localDevice,
          },
        ];
        this.callbacks.onConnectionStatus('ready');
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId
        );
      },
      onGuestConnected: (code, peerId) => {
        this.role = 'guest';
        this.roomCode = code;
        this.localId = peerId;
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

    // Measure CSS safe-area insets mapped to logical (possibly rotated) axes
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;left:env(safe-area-inset-left,0px);top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
    const pRect = probe.getBoundingClientRect();
    const physSafeLeft = Math.max(0, Math.round(pRect.left));
    const physSafeTop = Math.max(0, Math.round(pRect.top));
    const physSafeRight = Math.max(0, Math.round(window.innerWidth - pRect.right));
    probe.remove();

    this.safeLeft = rotated ? physSafeTop : physSafeLeft;
    this.safeTop = rotated ? physSafeRight : physSafeTop;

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

  public setMap(mapId: MapId): void {
    this.mapId = mapId;
    this.lavaPools = createInitialLavaPools(mapId);
    this.boostPads = createBoostPads(mapId);
    if (this.role === 'host') {
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
      });
    }
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId
    );
  }

  public async createRoom(name: string, heroId: HeroId, mapId: MapId): Promise<boolean> {
    gameAudio.unlock();
    this.setProfile(name, heroId);
    this.mapId = mapId;
    return this.net.createRoom();
  }

  public async joinRoom(code: string, name: string, heroId: HeroId): Promise<boolean> {
    gameAudio.unlock();
    this.setProfile(name, heroId);
    return this.net.joinRoom(code, this.localName, this.localHeroId, this.localDevice);
  }

  public startPracticeMatch(name: string, heroId: HeroId, mapId: MapId): void {
    gameAudio.unlock();
    gameAudio.startMusic();
    this.net.destroy();
    this.setProfile(name, heroId);
    this.mapId = mapId;
    this.role = 'practice';
    this.roomCode = 'BOTS';
    this.localId = 'player-local';
    this.lobbyMembers = [
      {
        id: this.localId,
        name: this.localName,
        heroId: this.localHeroId,
        isHost: true,
        deviceType: this.localDevice,
      },
    ];
    this.initMatchState(true);
    this.phase = 'PLAYING';
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId
    );
    this.emitHud();
  }

  public startHostMatch(): void {
    if (this.role !== 'host') return;
    gameAudio.unlock();
    gameAudio.startMusic();
    this.initMatchState(false);
    this.phase = 'PLAYING';
    this.net.broadcast({ type: 'start_match', mapId: this.mapId });
    this.net.broadcast({ type: 'event', event: { kind: 'match_start' } });
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId
    );
    this.emitHud();
  }

  public playAgain(): void {
    gameAudio.unlock();
    if (this.role === 'practice') {
      this.initMatchState(true);
      this.phase = 'PLAYING';
      this.emitHud();
      return;
    }
    if (this.role === 'host') {
      this.initMatchState(false);
      this.phase = 'PLAYING';
      this.net.broadcast({ type: 'rematch', mapId: this.mapId });
      this.emitHud();
    }
  }

  public leaveToLobby(): void {
    this.net.destroy();
    gameAudio.stopMusic();
    this.role = 'none';
    this.roomCode = '';
    this.phase = 'LOBBY';
    this.winnerId = null;
    this.lobbyMembers = [];
    this.players.clear();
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
    this.zone = createInitialZone();
    this.callbacks.onLobbyUpdate([], 'LOBBY', '', 'none', this.mapId);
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
    gameAudio.unlock();
    const lp = this.players.get(this.localId);
    const list = lp?.unlockedWeapons?.length ? lp.unlockedWeapons : BASE_WEAPON_ORDER;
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
    } else if (code === 'KeyQ') {
      this.swapWeapon();
    } else if (code === 'Digit1') {
      this.selectWeapon('rifle');
    } else if (code === 'Digit2') {
      this.selectWeapon('shotgun');
    } else if (code === 'Digit3') {
      this.selectWeapon('plasma');
    } else if (code === 'Digit4') {
      this.selectWeapon('rocket');
    } else if (code === 'Digit5') {
      this.selectWeapon('railgun');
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
    if (this.phase === 'PLAYING' && Math.abs(e.deltaY) > 1) {
      this.swapWeapon(e.deltaY > 0 ? 1 : -1);
    }
  };

  private bindDesktopEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private unbindDesktopEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
  }

  // --- Match Initialization ---
  private createPlayerState(member: LobbyMember, spawnIdx: number, isBot = false): PlayerState {
    const hero = HEROES[member.heroId];
    const sp = SPAWN_POINTS[spawnIdx % SPAWN_POINTS.length];
    return {
      id: member.id,
      name: member.name,
      heroId: member.heroId,
      isHost: member.isHost,
      isBot,
      deviceType: isBot ? undefined : member.deviceType || 'pc',
      x: sp.x,
      y: sp.y,
      vx: 0,
      vy: 0,
      aimAngle: Math.atan2(ARENA_HEIGHT / 2 - sp.y, ARENA_WIDTH / 2 - sp.x),
      hp: hero.maxHp,
      maxHp: hero.maxHp,
      shield: hero.maxShield * 0.5,
      maxShield: hero.maxShield,
      kills: 0,
      deaths: 0,
      shotsFired: 0,
      shotsHit: 0,
      xp: 0,
      nextLevelXp: getLevelXpRequired(1),
      level: 1,
      perks: [],
      pendingPerkChoices: [],
      alive: true,
      respawnTimer: 0,
      spawnShieldTimer: SPAWN_SHIELD_SECONDS,
      weapon: 'rifle',
      unlockedWeapons: [...BASE_WEAPON_ORDER],
      ammo: createInitialAmmo(),
      reloading: false,
      reloadProgress: 0,
      dashCooldown: 0,
      dashActiveTimer: 0,
      dashAngle: 0,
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
      recentKills: [],
      botStrafeDir: Math.random() < 0.5 ? -1 : 1,
      botDecisionTimer: 0.4,
      botFireTimer: 0.3,
      botCoverTimer: 0,
      botGrenadeTimer: 4 + Math.random() * 5,
    };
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
    this.meteors = [];
    this.supplyDrops = [];
    this.activeChaos = null;
    this.nextChaosTimer = CHAOS_EVENT_FIRST_DELAY;
    this.meteorSpawnAccum = 0;
    this.lastChaosType = null;
    this.pickups = createInitialPickups();
    this.crates = createInitialCrates();
    this.lavaPools = createInitialLavaPools(this.mapId);
    this.boostPads = createBoostPads(this.mapId);
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.zone = createInitialZone();
    this.firstBloodClaimed = false;
    this.announcement = null;
    this.winnerId = null;
    this.matchTime = 0;
    this.tick = 0;
    this.localWeapon = 'rifle';
    this.shakeMag = 0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.dirDamage = [];

    this.lobbyMembers.forEach((m, i) => {
      this.players.set(m.id, this.createPlayerState(m, i, false));
    });

    if (addBots) {
      const botNames = ['Drone Alpha', 'Drone Bravo', 'Drone Nova'];
      const heroIds: HeroId[] = (['commando', 'cyborg', 'shadow', 'medic'] as HeroId[]).filter(
        (id) => id !== this.localHeroId
      );
      botNames.forEach((bName, i) => {
        const botId = `bot-${i + 1}`;
        this.players.set(
          botId,
          this.createPlayerState(
            { id: botId, name: bName, heroId: heroIds[i % heroIds.length], isHost: false },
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
          const member: LobbyMember = {
            id: fromPeerId,
            name: cleanName,
            heroId: HEROES[msg.heroId] ? msg.heroId : 'commando',
            isHost: false,
            deviceType: msg.deviceType === 'mob' ? 'mob' : 'pc',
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
        });
        this.net.broadcast({
          type: 'lobby_update',
          lobby: [...this.lobbyMembers],
          phase: this.phase,
          mapId: this.mapId,
        });
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId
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
        this.lavaPools = createInitialLavaPools(msg.mapId);
        this.boostPads = createBoostPads(msg.mapId);
        this.phase = msg.phase === 'PLAYING' ? 'PLAYING' : 'STAGING';
        if (this.phase === 'PLAYING') gameAudio.startMusic();
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId
        );
      } else if (msg.type === 'room_full') {
        this.leaveToLobby();
        this.callbacks.onConnectionStatus('error', 'This battle room is full (4/4 players).');
      } else if (msg.type === 'lobby_update') {
        this.lobbyMembers = msg.lobby;
        this.mapId = msg.mapId;
        this.lavaPools = createInitialLavaPools(msg.mapId);
        this.boostPads = createBoostPads(msg.mapId);
        if (msg.phase === 'STAGING' && this.phase === 'LOBBY') this.phase = 'STAGING';
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId
        );
      } else if (msg.type === 'start_match' || msg.type === 'rematch') {
        gameAudio.unlock();
        gameAudio.startMusic();
        this.mapId = msg.mapId;
        this.lavaPools = createInitialLavaPools(msg.mapId);
        this.boostPads = createBoostPads(msg.mapId);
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
        this.zone = createInitialZone();
        this.winnerId = null;
        this.localWeapon = 'rifle';
        this.phase = 'PLAYING';
        this.callbacks.onLobbyUpdate(
          [...this.lobbyMembers],
          this.phase,
          this.roomCode,
          this.role,
          this.mapId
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
    if (this.role === 'host') {
      this.net.broadcast({
        type: 'lobby_update',
        lobby: [...this.lobbyMembers],
        phase: this.phase,
        mapId: this.mapId,
      });
    }
    this.callbacks.onLobbyUpdate(
      [...this.lobbyMembers],
      this.phase,
      this.roomCode,
      this.role,
      this.mapId
    );
  }

  private applySnapshot(snap: WorldSnapshot): void {
    this.phase = snap.phase;
    this.mapId = snap.mapId;
    this.winnerId = snap.winnerId;
    this.matchTime = snap.matchTime;
    this.zone = { ...snap.zone };
    this.activeChaos = snap.activeChaos ? { ...snap.activeChaos } : null;
    this.meteors = [...snap.meteors];
    this.supplyDrops = [...snap.supplyDrops];

    for (const lpSnap of snap.lavaPools) {
      const pool = this.lavaPools.find((p) => p.id === lpSnap.id);
      if (pool) {
        pool.phase = lpSnap.phase;
        pool.timer = lpSnap.timer;
      }
    }

    const seen = new Set<string>();
    for (const ps of snap.players) {
      seen.add(ps.id);
      let existing = this.players.get(ps.id);
      if (!existing) {
        existing = {
          id: ps.id,
          name: ps.name,
          heroId: ps.heroId,
          isHost: ps.isHost,
          deviceType: ps.deviceType,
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
          shotsFired: ps.shotsFired,
          shotsHit: ps.shotsHit,
          xp: ps.xp,
          nextLevelXp: ps.nextLevelXp,
          level: ps.level,
          perks: [...ps.perks],
          pendingPerkChoices: [...ps.pendingPerkChoices],
          alive: ps.alive,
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
          killStreak: 0,
          recentKills: [],
          targetX: ps.x,
          targetY: ps.y,
          targetAim: ps.aimAngle,
        };
        this.players.set(ps.id, existing);
      } else {
        existing.name = ps.name;
        existing.heroId = ps.heroId;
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
        existing.shotsFired = ps.shotsFired;
        existing.shotsHit = ps.shotsHit;
        existing.xp = ps.xp;
        existing.nextLevelXp = ps.nextLevelXp;
        existing.level = ps.level;
        existing.perks = [...ps.perks];
        existing.pendingPerkChoices = [...ps.pendingPerkChoices];
        existing.alive = ps.alive;
        existing.respawnTimer = ps.respawnTimer;
        existing.spawnShieldTimer = ps.spawnShieldTimer;
        existing.weapon = ps.weapon;
        existing.unlockedWeapons = [...ps.unlockedWeapons];
        existing.ammo = { mag: { ...ps.mag }, reserve: { ...ps.reserve } };
        existing.reloading = ps.reloading;
        existing.reloadProgress = ps.reloadProgress;
        existing.dashCooldown = ps.dashCooldown;
        existing.dashActiveTimer = ps.dashActiveTimer;
        existing.grenadeCooldown = ps.grenadeCooldown;
        existing.hitFlashTimer = ps.hitFlashTimer;
        existing.healingInPod = ps.healingInPod;
        existing.outsideZone = ps.outsideZone;
        if (ps.activeEmote) existing.activeEmote = ps.activeEmote;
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
    }));

    const snapPickMap = new Map(snap.pickups.map((p) => [p.id, p]));
    this.pickups = this.pickups.filter((p) => snapPickMap.has(p.id));
    for (const sp of snap.pickups) {
      const existing = this.pickups.find((p) => p.id === sp.id);
      if (existing) {
        existing.active = sp.active;
        existing.x = sp.x;
        existing.y = sp.y;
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
      ev.weapon !== 'meteor'
    ) {
      gameAudio.playShot(ev.weapon, vol);
      if (ev.x !== undefined && ev.y !== undefined && ev.color) {
        this.spawnBurst(ev.x, ev.y, ev.color, ev.weapon === 'shotgun' || ev.weapon === 'rocket' ? 7 : 3, 190, 'spark');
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
        life: 0.3,
        maxLife: 0.3,
        width: 7,
      });
      this.spawnBurst(ev.x2, ev.y2, ev.color || '#67e8f9', 10, 220, 'electric');
      if (ev.targetId === this.localId) this.shakeMag = Math.max(this.shakeMag, 6.5);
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
      if (ev.damage) {
        this.floatingTexts.push({
          id: `ft-${++this.ftCounter}`,
          x: ev.x + (Math.random() - 0.5) * 14,
          y: ev.y - 24,
          vy: -58,
          text: `${ev.damage}`,
          color: ev.isShield ? '#38bdf8' : ev.damage >= 60 ? '#fb923c' : '#fef08a',
          scale: ev.damage >= 60 ? 1.4 : ev.damage >= 30 ? 1.25 : 0.98,
          life: 0.72,
          maxLife: 0.72,
        });
      }
      this.spawnBurst(ev.x, ev.y, ev.isShield ? '#38bdf8' : '#fb7185', 6, 170, 'spark');
      if (ev.killerId === this.localId && ev.victimId !== this.localId) {
        gameAudio.playHit(false);
        this.hitMarkerTimer = 0.16;
        this.hitMarkerKill = false;
      }
      if (ev.victimId === this.localId) {
        this.damageFlash = 0.85;
        this.shakeMag = Math.max(this.shakeMag, 6);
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
        size: r * 0.72,
        color: ev.color || '#fb923c',
        alpha: 0.95,
        life: 0.36,
        maxLife: 0.36,
        drag: 1,
        kind: 'ring',
      });
      this.spawnBurst(ev.x, ev.y, ev.color || '#fb923c', 22, 330, 'spark');
      this.spawnBurst(ev.x, ev.y, '#94a3b8', 11, 140, 'smoke');
      if (distToLocal < 640) {
        this.shakeMag = Math.max(this.shakeMag, 14 * (1 - distToLocal / 720));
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
        if (ev.pickupType === 'weapon_rocket') this.localWeapon = 'rocket';
        else if (ev.pickupType === 'weapon_railgun') this.localWeapon = 'railgun';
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
        this.shakeMag = Math.max(this.shakeMag, 8.5);
        this.hitMarkerTimer = 0.24;
        this.hitMarkerKill = true;
      }
      if (ev.x !== undefined && ev.y !== undefined) {
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: 0,
          vy: 0,
          size: 38,
          color: ev.victimColor || '#fb7185',
          alpha: 0.9,
          life: 0.38,
          maxLife: 0.38,
          drag: 1,
          kind: 'ring',
        });
        this.spawnBurst(ev.x, ev.y, ev.victimColor || '#fb7185', 22, 320, 'spark');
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
    } else if (ev.kind === 'match_over' && ev.winnerId) {
      this.phase = 'GAME_OVER';
      this.winnerId = ev.winnerId;
      gameAudio.playVictory(ev.winnerId === this.localId);
      this.emitHud();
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
    this.tapShotQueued = false;
    this.dashQueued = false;
    this.reloadQueued = false;
    this.grenadeQueued = false;

    this.localInputBuf.moveX = moveX;
    this.localInputBuf.moveY = moveY;
    this.localInputBuf.aimAngle = aimAngle;
    this.localInputBuf.firing = firing;
    this.localInputBuf.dash = dash;
    this.localInputBuf.reload = reload;
    this.localInputBuf.throwGrenade = throwGrenade;
    this.localInputBuf.weapon = this.localWeapon;
    this.localInputBuf.seq = ++this.seq;
    return this.localInputBuf;
  }

  private update(dt: number): void {
    this.time += dt;
    if (this.touchAimHoldTimer > 0 && !this.touchAimActive && !this.touchFiring) {
      this.touchAimHoldTimer = Math.max(0, this.touchAimHoldTimer - dt);
    }

    if (this.phase === 'LOBBY' || this.phase === 'STAGING') {
      this.cameraX = ARENA_WIDTH / 2 + Math.sin(this.time * 0.22) * 180;
      this.cameraY = ARENA_HEIGHT / 2 + Math.cos(this.time * 0.18) * 100;
      this.updateParticles(dt);
      return;
    }

    if (this.announcement && this.time - this.announcement.timestamp > 2.6) {
      this.announcement = null;
    }

    if (this.phase === 'PLAYING') {
      if (this.paused && this.role === 'practice') {
        // Freeze solo match completely while device is held vertically in portrait mode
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
        this.inputSendAccum += dt;
        if (
          this.inputSendAccum >= 0.032 ||
          localInput.dash ||
          localInput.reload ||
          localInput.firing ||
          localInput.throwGrenade
        ) {
          this.inputSendAccum = 0;
          this.net.sendToHost({ type: 'input', payload: localInput });
        }
        this.players.forEach((p) => {
          if (p.targetX !== undefined && p.targetY !== undefined) {
            const blend = 1 - Math.exp(-16 * dt);
            p.x += (p.targetX - p.x) * blend;
            p.y += (p.targetY - p.y) * blend;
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
          if (
            proj.weapon === 'rocket' &&
            this.quality !== 'low' &&
            this.particles.length < this.getMaxParticles() &&
            Math.random() < 0.6
          ) {
            this.particles.push({
              x: proj.x,
              y: proj.y,
              vx: (Math.random() - 0.5) * 28,
              vy: (Math.random() - 0.5) * 28,
              size: 6,
              color: '#cbd5e1',
              alpha: 0.55,
              life: 0.35,
              maxLife: 0.35,
              drag: 0.92,
              kind: 'smoke',
            });
          }
        }
      } else {
        this.matchTime += dt;
        this.tick++;
        this.stepSimulation(dt, localInput);

        if (this.role === 'host') {
          this.snapshotAccum += dt;
          if (this.snapshotAccum >= 0.045) {
            this.snapshotAccum = 0;
            this.net.broadcast({ type: 'snapshot', data: this.buildSnapshot() });
          }
        }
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

    this.updateParticles(dt);
    this.updateBeams(dt);
    this.updateFloatingTexts(dt);

    const hudInterval = this.quality === 'low' ? 0.1 : 0.08;
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= hudInterval) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private triggerRandomChaosEvent(): void {
    const options: ChaosEventType[] = ['SUPPLY_DROP', 'OVERDRIVE', 'METEOR_STRIKE'].filter(
      (t) => t !== this.lastChaosType
    ) as ChaosEventType[];
    const chosen = options[Math.floor(Math.random() * options.length)];
    this.lastChaosType = chosen;

    if (chosen === 'SUPPLY_DROP') {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * Math.min(200, this.zone.radius * 0.55);
      const x = clamp(this.zone.centerX + Math.cos(ang) * dist, 140, ARENA_WIDTH - 140);
      const y = clamp(this.zone.centerY + Math.sin(ang) * dist, 140, ARENA_HEIGHT - 140);
      this.supplyDrops.push({ id: `sd-${++this.hazardCounter}`, x, y, timer: 2.4, maxTimer: 2.4 });
      this.activeChaos = { type: 'SUPPLY_DROP', timer: 3.0, maxTimer: 3.0 };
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
    } else {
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
    }
  }

  private stepSimulation(dt: number, localInput: InputPayload): void {
    // 0. Chaos Events Scheduler
    this.nextChaosTimer -= dt;
    if (this.nextChaosTimer <= 0) {
      this.nextChaosTimer = CHAOS_EVENT_INTERVAL;
      this.triggerRandomChaosEvent();
    }
    if (this.activeChaos) {
      this.activeChaos.timer -= dt;
      if (this.activeChaos.type === 'METEOR_STRIKE') {
        this.meteorSpawnAccum -= dt;
        if (this.meteorSpawnAccum <= 0) {
          this.meteorSpawnAccum = 0.85;
          const alive = Array.from(this.players.values()).filter((p) => p.alive);
          const anchor = alive.length > 0 ? alive[Math.floor(Math.random() * alive.length)] : null;
          const mx = anchor
            ? clamp(anchor.x + (Math.random() - 0.5) * 260, 80, ARENA_WIDTH - 80)
            : 200 + Math.random() * (ARENA_WIDTH - 400);
          const my = anchor
            ? clamp(anchor.y + (Math.random() - 0.5) * 220, 80, ARENA_HEIGHT - 80)
            : 180 + Math.random() * (ARENA_HEIGHT - 360);
          this.meteors.push({
            id: `mt-${++this.hazardCounter}`,
            x: mx,
            y: my,
            radius: 74,
            timer: 1.55,
            maxTimer: 1.55,
          });
        }
      }
      if (this.activeChaos.timer <= 0) this.activeChaos = null;
    }

    // Update Supply Drops landing
    let sdWrite = 0;
    for (let i = 0; i < this.supplyDrops.length; i++) {
      const sd = this.supplyDrops[i];
      sd.timer -= dt;
      if (sd.timer <= 0) {
        this.emitGameEvent({ kind: 'explosion', x: sd.x, y: sd.y, radius: 64, color: '#fbbf24' });
        const heavyType: PickupType = Math.random() < 0.5 ? 'weapon_rocket' : 'weapon_railgun';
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

    // Update Meteor Strikes exploding
    let mtWrite = 0;
    for (let i = 0; i < this.meteors.length; i++) {
      const mt = this.meteors[i];
      mt.timer -= dt;
      if (mt.timer <= 0) {
        this.emitGameEvent({ kind: 'explosion', x: mt.x, y: mt.y, radius: mt.radius, color: '#f97316' });
        this.players.forEach((p) => {
          if (!p.alive) return;
          if (Math.hypot(p.x - mt.x, p.y - mt.y) <= mt.radius + PLAYER_RADIUS) {
            this.applyDamage(p, 46, 'meteor', 'meteor', mt.x, mt.y);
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
        const shrinkRate = this.matchTime > 50 ? 9.5 : 6.8;
        this.zone.radius = Math.max(this.zone.minRadius, this.zone.radius - shrinkRate * dt);
      }
      if (this.zone.radius < 360) {
        this.zone.stage = 3;
        this.zone.damagePerSec = 14;
      } else if (this.zone.radius < 600) {
        this.zone.stage = 2;
        this.zone.damagePerSec = 11;
      } else {
        this.zone.stage = 1;
        this.zone.damagePerSec = 8;
      }
    }

    this.zoneDamageAccum += dt;
    const applyZoneTick = this.zoneDamageAccum >= 0.5;
    if (applyZoneTick) this.zoneDamageAccum = 0;

    this.survivalXpAccum += dt;
    const grantSurvivalXp = this.survivalXpAccum >= 1.0;
    if (grantSurvivalXp) this.survivalXpAccum = 0;

    const overdrive = this.activeChaos?.type === 'OVERDRIVE';

    // Players
    this.players.forEach((p) => {
      if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
      if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
      if (p.spawnShieldTimer > 0) p.spawnShieldTimer = Math.max(0, p.spawnShieldTimer - dt);
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      if (p.grenadeCooldown > 0) p.grenadeCooldown = Math.max(0, p.grenadeCooldown - dt);
      if (p.activeEmote) {
        p.activeEmote.timer -= dt;
        if (p.activeEmote.timer <= 0) p.activeEmote = null;
      }

      const fc = this.fireCooldowns.get(p.id) || 0;
      if (fc > 0) this.fireCooldowns.set(p.id, Math.max(0, fc - dt));

      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) this.respawnPlayer(p);
        return;
      }

      if (grantSurvivalXp) this.grantXp(p, 3);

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
          this.emptyRemoteInputBuf.aimAngle = p.aimAngle;
          this.emptyRemoteInputBuf.weapon = p.weapon;
          input = this.emptyRemoteInputBuf;
        }
      }

      if (input.weapon !== p.weapon && WEAPONS[input.weapon] && p.unlockedWeapons.includes(input.weapon)) {
        p.weapon = input.weapon;
        p.reloading = false;
        p.reloadProgress = 0;
        this.reloadTimers.delete(p.id);
      }

      p.aimAngle = input.aimAngle;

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

      // Check Space Station Boost Pads
      if (p.boostTimer <= 0) {
        for (const pad of this.boostPads) {
          if (p.x >= pad.x && p.x <= pad.x + pad.w && p.y >= pad.y && p.y <= pad.y + pad.h) {
            p.boostTimer = 0.28;
            p.boostVx = pad.dirX * pad.force;
            p.boostVy = pad.dirY * pad.force;
            this.emitGameEvent({ kind: 'boost', targetId: p.id, x: p.x, y: p.y });
            break;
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
        p.vx = Math.cos(p.dashAngle) * DASH_SPEED;
        p.vy = Math.sin(p.dashAngle) * DASH_SPEED;
      } else {
        const perkSpd = p.perks.includes('swift_dash') ? 1.12 : 1.0;
        const odSpd = overdrive ? 1.24 : 1.0;
        const speed = BASE_PLAYER_SPEED * hero.speedBonus * perkSpd * odSpd;
        p.vx = input.moveX * speed;
        p.vy = input.moveY * speed;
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
        if (!p.alive || !pk.active) return;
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
          } else if (pk.type === 'weapon_rocket') {
            if (!p.unlockedWeapons.includes('rocket')) p.unlockedWeapons.push('rocket');
            p.ammo.mag.rocket = WEAPONS.rocket.magSize;
            p.ammo.reserve.rocket = WEAPONS.rocket.reserveMax;
            p.weapon = 'rocket';
            p.reloading = false;
            if (p.id === this.localId) this.localWeapon = 'rocket';
            used = true;
          } else if (pk.type === 'weapon_railgun') {
            if (!p.unlockedWeapons.includes('railgun')) p.unlockedWeapons.push('railgun');
            p.ammo.mag.railgun = WEAPONS.railgun.magSize;
            p.ammo.reserve.railgun = WEAPONS.railgun.reserveMax;
            p.weapon = 'railgun';
            p.reloading = false;
            if (p.id === this.localId) this.localWeapon = 'railgun';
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

    // Bouncing Grenades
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

      if (g.fuse <= 0) {
        this.triggerSplashExplosion(g.x, g.y, g.splashRadius, g.damage, g.ownerId, 'grenade', '#fb7185');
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
      if (proj.x < 18 || proj.x > ARENA_WIDTH - 18 || proj.y < 18 || proj.y > ARENA_HEIGHT - 18) hit = true;
      if (!hit) {
        for (const w of ARENA_WALLS) {
          if (circleIntersectsRect(proj.x, proj.y, proj.radius, w.x, w.y, w.w, w.h)) {
            hit = true;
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
        for (const p of this.players.values()) {
          if (!p.alive || p.id === proj.ownerId) continue;
          if (Math.hypot(proj.x - p.x, proj.y - p.y) <= PLAYER_RADIUS + proj.radius) {
            hit = true;
            if (proj.splashRadius <= 0) {
              const shooter = this.players.get(proj.ownerId);
              if (shooter) shooter.shotsHit += 1;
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
          this.spawnBurst(proj.x, proj.y, proj.color, 4, 150, 'spark');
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
        roll < 0.28
          ? 'health'
          : roll < 0.52
          ? 'shield'
          : roll < 0.72
          ? 'ammo'
          : roll < 0.86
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

    const rateMult = (p.perks.includes('rapid_fire') ? 0.78 : 1.0) * (overdrive ? 0.72 : 1.0);
    this.fireCooldowns.set(p.id, spec.fireRate * rateMult);

    const dmgMult =
      (p.perks.includes('heavy_rounds') ? 1.18 : 1.0) *
      (p.perks.includes('boom_radius') && spec.splashRadius > 0 ? 1.2 : 1.0);
    const splashMult = p.perks.includes('boom_radius') ? 1.35 : 1.0;

    const muzzleDist = p.weapon === 'railgun' ? 38 : 30;
    const mx = p.x + Math.cos(p.aimAngle) * muzzleDist;
    const my = p.y + Math.sin(p.aimAngle) * muzzleDist;

    if (spec.isHitscan) {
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
        if (blocked) break;
      }

      this.players.forEach((other) => {
        if (!other.alive || other.id === p.id) return;
        const d = distPointToSegment(other.x, other.y, mx, my, endX, endY);
        if (d <= PLAYER_RADIUS + 8) {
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
          radius: spec.radius,
          color: spec.color,
          glow: spec.glow,
          life,
          maxLife: life,
          splashRadius: spec.splashRadius * splashMult,
          knockback: spec.knockback,
        });
      }
      this.emitGameEvent({ kind: 'shot', weapon: p.weapon, targetId: p.id, x: mx, y: my, color: spec.color });
    }

    if (p.id === this.localId) {
      this.shakeMag = Math.max(
        this.shakeMag,
        p.weapon === 'rocket' ? 8 : p.weapon === 'railgun' ? 7 : p.weapon === 'shotgun' ? 4.5 : p.weapon === 'plasma' ? 4 : 1.5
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
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= radius + PLAYER_RADIUS) {
        const falloff = clamp(1 - d / (radius + PLAYER_RADIUS + 20), 0.42, 1);
        const finalDmg = Math.round(damage * falloff * (p.id === ownerId ? 0.5 : 1));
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

  private applyDamage(
    victim: PlayerState,
    amount: number,
    attackerId: string,
    weapon: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor',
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

    // Vampire Rounds perk lifesteal
    const attacker = this.players.get(attackerId);
    if (attacker && attacker.id !== victim.id && attacker.perks.includes('vampire') && attacker.alive) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.max(1, Math.round(amount * 0.2)));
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

  private handlePlayerDeath(
    victim: PlayerState,
    attackerId: string | undefined,
    weapon: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor'
  ): void {
    victim.alive = false;
    victim.deaths += 1;
    victim.killStreak = 0;
    victim.recentKills = [];
    victim.respawnTimer = RESPAWN_SECONDS;
    victim.reloading = false;

    const attacker = attackerId ? this.players.get(attackerId) : undefined;
    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      attacker.killStreak += 1;
      attacker.recentKills = attacker.recentKills.filter((t) => this.time - t < 7.5);
      attacker.recentKills.push(this.time);
      this.grantXp(attacker, 65);

      let announce: { type: AnnouncerType; title: string; color: string } | null = null;
      if (!this.firstBloodClaimed) {
        this.firstBloodClaimed = true;
        announce = { type: 'FIRST_BLOOD', title: 'FIRST BLOOD!', color: '#fb7185' };
      } else if (attacker.killStreak >= 4 || attacker.recentKills.length >= 4) {
        announce = { type: 'RAMPAGE', title: 'RAMPAGE!', color: '#f97316' };
      } else if (attacker.recentKills.length === 3 || attacker.killStreak === 3) {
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

    const hazardName =
      weapon === 'zone'
        ? 'Danger Zone'
        : weapon === 'lava'
        ? 'Lava Pool'
        : weapon === 'meteor'
        ? 'Meteor'
        : 'Hazard';

    this.emitGameEvent({
      kind: 'kill',
      x: victim.x,
      y: victim.y,
      weapon,
      killerId: attacker?.id,
      killerName: attacker?.name || hazardName,
      killerColor: attacker ? HEROES[attacker.heroId].color : '#fb7185',
      victimId: victim.id,
      victimName: victim.name,
      victimColor: HEROES[victim.heroId].color,
    });

    if (attacker && attacker.kills >= WIN_KILLS && this.phase === 'PLAYING') {
      this.phase = 'GAME_OVER';
      this.winnerId = attacker.id;
      this.emitGameEvent({ kind: 'match_over', winnerId: attacker.id });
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
    this.reloadTimers.delete(p.id);
    this.spawnBurst(p.x, p.y, HEROES[p.heroId].color, 14, 180, 'spark');
  }

  private computeSmartBotInput(bot: PlayerState, dt: number): InputPayload {
    bot.botDecisionTimer = (bot.botDecisionTimer || 0) - dt;
    bot.botFireTimer = (bot.botFireTimer || 0) - dt;
    bot.botGrenadeTimer = (bot.botGrenadeTimer || 0) - dt;

    if (bot.botDecisionTimer <= 0) {
      bot.botDecisionTimer = 0.65 + Math.random() * 0.9;
      bot.botStrafeDir = Math.random() < 0.5 ? -1 : 1;
      if (Math.random() < 0.22) {
        bot.weapon =
          bot.unlockedWeapons[Math.floor(Math.random() * bot.unlockedWeapons.length)] || 'rifle';
      }
    }

    let target: PlayerState | null = null;
    let targetDist = Infinity;
    this.players.forEach((p) => {
      if (p.id === bot.id || !p.alive) return;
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

    // Dodge warning lava pools or meteors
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
    } else if (distToZone > this.zone.radius - 45) {
      const ang = Math.atan2(this.zone.centerY - bot.y, this.zone.centerX - bot.x);
      mx = Math.cos(ang);
      my = Math.sin(ang);
      dash = distToZone > this.zone.radius;
    } else if (bot.hp < bot.maxHp * 0.48) {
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
    } else {
      const nicePickup = this.pickups.find(
        (pk) =>
          pk.active &&
          ((pk.type.startsWith('weapon_') &&
            !bot.unlockedWeapons.includes(pk.type === 'weapon_rocket' ? 'rocket' : 'railgun')) ||
            (pk.type === 'shield' && bot.shield < bot.maxShield * 0.5)) &&
          Math.hypot(pk.x - bot.x, pk.y - bot.y) < 290
      );
      if (nicePickup) {
        const ang = Math.atan2(nicePickup.y - bot.y, nicePickup.x - bot.x);
        mx = Math.cos(ang);
        my = Math.sin(ang);
      } else if (bot.reloading && target) {
        const t = target as PlayerState;
        let bestWall = ARENA_WALLS[0];
        let bestWallD = Infinity;
        for (const w of ARENA_WALLS) {
          const wx = w.x + w.w / 2;
          const wy = w.y + w.h / 2;
          const d = Math.hypot(wx - bot.x, wy - bot.y);
          if (d < bestWallD) {
            bestWallD = d;
            bestWall = w;
          }
        }
        const wx = bestWall.x + bestWall.w / 2;
        const wy = bestWall.y + bestWall.h / 2;
        const awayAng = Math.atan2(wy - t.y, wx - t.x);
        const cx = wx + Math.cos(awayAng) * 52;
        const cy = wy + Math.sin(awayAng) * 52;
        const cd = Math.hypot(cx - bot.x, cy - bot.y);
        if (cd > 16) {
          mx = (cx - bot.x) / cd;
          my = (cy - bot.y) / cd;
        }
      } else if (target) {
        const t = target as PlayerState;
        const dir = Math.atan2(t.y - bot.y, t.x - bot.x);
        const strafe = bot.botStrafeDir || 1;
        const ideal = bot.weapon === 'shotgun' ? 160 : bot.weapon === 'railgun' ? 410 : 280;
        const approach = targetDist > ideal + 60 ? 0.85 : targetDist < ideal - 60 ? -0.55 : 0;
        mx = Math.cos(dir) * approach + Math.cos(dir + Math.PI / 2) * strafe * 0.72;
        my = Math.sin(dir) * approach + Math.sin(dir + Math.PI / 2) * strafe * 0.72;
      }
    }

    if (target) {
      const t = target as PlayerState;
      const dir = Math.atan2(t.y - bot.y, t.x - bot.x);
      aimAngle = dir + (Math.random() - 0.5) * 0.08;
      let blocked = false;
      for (const w of ARENA_WALLS) {
        if (segmentIntersectsRect(bot.x, bot.y, t.x, t.y, w.x, w.y, w.w, w.h)) {
          blocked = true;
          break;
        }
      }
      if (!blocked && targetDist < 580 && (bot.botFireTimer || 0) <= 0) firing = true;
      if (targetDist > 160 && targetDist < 420 && bot.grenadeCooldown <= 0 && (bot.botGrenadeTimer || 0) <= 0) {
        throwGrenade = true;
        bot.botGrenadeTimer = 7 + Math.random() * 5;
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
      weapon: bot.weapon,
      seq: 0,
    };
  }

  private buildSnapshot(): WorldSnapshot {
    return {
      tick: this.tick,
      phase: this.phase,
      mapId: this.mapId,
      winnerId: this.winnerId,
      matchTime: this.matchTime,
      zone: { ...this.zone },
      activeChaos: this.activeChaos ? { ...this.activeChaos } : null,
      lavaPools: this.lavaPools.map((p) => ({ id: p.id, phase: p.phase, timer: p.timer })),
      meteors: [...this.meteors],
      supplyDrops: [...this.supplyDrops],
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        heroId: p.heroId,
        isHost: p.isHost,
        deviceType: p.deviceType,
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
        shotsFired: p.shotsFired,
        shotsHit: p.shotsHit,
        xp: p.xp,
        nextLevelXp: p.nextLevelXp,
        level: p.level,
        perks: [...p.perks],
        pendingPerkChoices: [...p.pendingPerkChoices],
        alive: p.alive,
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
        grenadeCooldown: Math.round(p.grenadeCooldown * 10) / 10,
        hitFlashTimer: p.hitFlashTimer,
        healingInPod: !!p.healingInPod,
        outsideZone: !!p.outsideZone,
        activeEmote: p.activeEmote ? { ...p.activeEmote } : null,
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
    const shakeX = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const lp = this.players.get(this.localId);

    this.playerListCache.length = 0;
    this.players.forEach((p) => {
      this.playerListCache.push(p);
    });

    const rs = this.renderState;
    rs.mapId = this.mapId;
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

    this.renderer.render(this.ctx, this.viewWidth, this.viewHeight, rs);
  }

  private emitHud(): void {
    const lp = this.players.get(this.localId);
    const w = lp?.weapon || this.localWeapon;
    const wSpec = WEAPONS[w];
    const playersSorted = Array.from(this.players.values())
      .map((p) => {
        const accuracy = p.shotsFired > 0 ? Math.min(100, Math.round((p.shotsHit / p.shotsFired) * 100)) : 0;
        const mvpScore = Math.max(0, p.kills * 100 + p.shotsHit * 6 - p.deaths * 15);
        return {
          id: p.id,
          name: p.name,
          heroId: p.heroId,
          color: HEROES[p.heroId].color,
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          shield: Math.round(p.shield),
          maxShield: p.maxShield,
          kills: p.kills,
          deaths: p.deaths,
          accuracy,
          level: p.level,
          mvpScore,
          alive: p.alive,
          respawnTimer: Math.max(0, p.respawnTimer),
          isHost: p.isHost,
          isBot: p.isBot,
          deviceType: p.deviceType,
          outsideZone: p.outsideZone,
        };
      })
      .sort((a, b) => b.kills - a.kills || b.mvpScore - a.mvpScore || a.deaths - b.deaths);

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mapId: this.mapId,
      localId: this.localId,
      roomCode: this.roomCode,
      role: this.role,
      winnerId: this.winnerId,
      matchTime: this.matchTime,
      players: playersSorted,
      localWeapon: w,
      localUnlockedWeapons: lp?.unlockedWeapons?.length ? [...lp.unlockedWeapons] : [...BASE_WEAPON_ORDER],
      localMag: lp?.ammo.mag[w] ?? wSpec.magSize,
      localMagMax: wSpec.magSize,
      localReserve: lp?.ammo.reserve[w] ?? wSpec.reserveMax,
      localReloading: lp?.reloading ?? false,
      localReloadProgress: lp?.reloadProgress ?? 0,
      localDashCooldown: lp?.dashCooldown ?? 0,
      localDashMaxCooldown: DASH_COOLDOWN * (lp?.perks.includes('swift_dash') ? 0.65 : 1),
      localGrenadeCooldown: lp?.grenadeCooldown ?? 0,
      localGrenadeMaxCooldown: GRENADE_COOLDOWN,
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
