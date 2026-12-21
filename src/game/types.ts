export type HeroId = 'commando' | 'cyborg' | 'shadow' | 'medic';

export type WeaponId = 'rifle' | 'shotgun' | 'plasma' | 'rocket' | 'railgun';

export type MapId = 'neon' | 'lava' | 'space';

export type GamePhase = 'LOBBY' | 'STAGING' | 'PLAYING' | 'GAME_OVER';

export type NetworkRole = 'none' | 'host' | 'guest' | 'practice';

export type GameMode = 'online' | 'solo';

export type DeviceType = 'pc' | 'mob';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type PickupType =
  | 'health'
  | 'shield'
  | 'ammo'
  | 'weapon_rocket'
  | 'weapon_railgun';

export type EmoteType = 'cool' | 'fire' | 'laugh' | 'gg';

export type AnnouncerType =
  | 'FIRST_BLOOD'
  | 'DOUBLE_KILL'
  | 'TRIPLE_KILL'
  | 'RAMPAGE'
  | 'SUPPLY_DROP'
  | 'OVERDRIVE'
  | 'METEOR_STRIKE'
  | 'LEVEL_UP';

export type ChaosEventType = 'SUPPLY_DROP' | 'OVERDRIVE' | 'METEOR_STRIKE';

export type PerkId =
  | 'vampire'
  | 'mega_shield'
  | 'swift_dash'
  | 'boom_radius'
  | 'rapid_fire'
  | 'heavy_rounds';

export interface PerkSpec {
  id: PerkId;
  name: string;
  desc: string;
  color: string;
}

export interface MapSpec {
  id: MapId;
  name: string;
  shortDesc: string;
  accent: string;
  hazardLabel: string;
}

export interface LavaPool {
  id: string;
  x: number;
  y: number;
  radius: number;
  phase: 'idle' | 'warning' | 'active';
  timer: number;
  cycleOffset: number;
}

export interface BoostPad {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dirX: number;
  dirY: number;
  force: number;
}

export interface MeteorTelegraph {
  id: string;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
}

export interface SupplyDropTelegraph {
  id: string;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
}

export interface ActiveChaosEvent {
  type: ChaosEventType;
  timer: number;
  maxTimer: number;
}

export interface HeroSpec {
  id: HeroId;
  name: string;
  role: string;
  color: string;
  accent: string;
  darkTint: string;
  avatar: string;
  speedBonus: number;
  maxHp: number;
  maxShield: number;
  traitLabel: string;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  color: string;
  glow: string;
  damage: number;
  fireRate: number;
  projectileSpeed: number;
  pellets: number;
  spread: number;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  radius: number;
  range: number;
  splashRadius: number;
  knockback: number;
  isHeavy?: boolean;
  isHitscan?: boolean;
}

export interface WallRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'metal' | 'energy';
  color?: string;
}

export interface HealthPod {
  id: string;
  x: number;
  y: number;
  radius: number;
  healPerSec: number;
  active: boolean;
}

export interface SupplyCrate {
  id: string;
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  hitFlash: number;
}

export interface Pickup {
  id: string;
  type: PickupType;
  x: number;
  y: number;
  active: boolean;
  respawnTimer: number;
  bobPhase: number;
  isCrateDrop?: boolean;
}

export interface PlayerWeaponState {
  mag: Record<WeaponId, number>;
  reserve: Record<WeaponId, number>;
}

export interface DangerZoneState {
  centerX: number;
  centerY: number;
  radius: number;
  targetRadius: number;
  minRadius: number;
  stage: number;
  active: boolean;
  damagePerSec: number;
}

export interface GrenadeEntity {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  fuse: number;
  maxFuse: number;
  rotation: number;
  radius: number;
  splashRadius: number;
  damage: number;
}

export interface BeamEffect {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  glow: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface ActiveEmote {
  emote: EmoteType;
  timer: number;
  maxTimer: number;
}

export interface AnnouncementBanner {
  id: string;
  type: AnnouncerType;
  title: string;
  subtitle: string;
  color: string;
  timestamp: number;
}

export interface DirectionalDamage {
  angle: number;
  timer: number;
  maxTimer: number;
}

export interface PlayerState {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  isBot?: boolean;
  deviceType?: DeviceType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  kills: number;
  deaths: number;
  shotsFired: number;
  shotsHit: number;
  xp: number;
  nextLevelXp: number;
  level: number;
  perks: PerkId[];
  pendingPerkChoices: PerkId[];
  alive: boolean;
  respawnTimer: number;
  spawnShieldTimer: number;
  weapon: WeaponId;
  unlockedWeapons: WeaponId[];
  ammo: PlayerWeaponState;
  reloading: boolean;
  reloadProgress: number;
  dashCooldown: number;
  dashActiveTimer: number;
  dashAngle: number;
  boostTimer: number;
  boostVx: number;
  boostVy: number;
  grenadeCooldown: number;
  walkPhase: number;
  muzzleFlashTimer: number;
  hitFlashTimer: number;
  lastDamagedBy?: string;
  healingInPod?: boolean;
  outsideZone?: boolean;
  activeEmote?: ActiveEmote | null;
  killStreak: number;
  recentKills: number[];
  // Interpolation targets (guest)
  targetX?: number;
  targetY?: number;
  targetAim?: number;
  // Smart Bot AI internals
  botStrafeDir?: number;
  botDecisionTimer?: number;
  botFireTimer?: number;
  botCoverTimer?: number;
  botGrenadeTimer?: number;
}

export interface Projectile {
  id: string;
  ownerId: string;
  weapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  damage: number;
  radius: number;
  color: string;
  glow: string;
  life: number;
  maxLife: number;
  splashRadius: number;
  knockback: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  drag: number;
  kind: 'spark' | 'smoke' | 'ring' | 'shell' | 'heal' | 'electric';
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  killerColor: string;
  victimName: string;
  victimColor: string;
  weapon: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor';
  timestamp: number;
}

export interface LobbyMember {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  deviceType?: DeviceType;
}

export interface InputPayload {
  moveX: number;
  moveY: number;
  aimAngle: number;
  firing: boolean;
  dash: boolean;
  reload: boolean;
  throwGrenade: boolean;
  weapon: WeaponId;
  seq: number;
}

export interface CompactPlayerSnapshot {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  deviceType?: DeviceType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  kills: number;
  deaths: number;
  shotsFired: number;
  shotsHit: number;
  xp: number;
  nextLevelXp: number;
  level: number;
  perks: PerkId[];
  pendingPerkChoices: PerkId[];
  alive: boolean;
  respawnTimer: number;
  spawnShieldTimer: number;
  weapon: WeaponId;
  unlockedWeapons: WeaponId[];
  mag: Record<WeaponId, number>;
  reserve: Record<WeaponId, number>;
  reloading: boolean;
  reloadProgress: number;
  dashCooldown: number;
  dashActiveTimer: number;
  grenadeCooldown: number;
  hitFlashTimer: number;
  healingInPod: boolean;
  outsideZone: boolean;
  activeEmote?: ActiveEmote | null;
}

export interface WorldSnapshot {
  tick: number;
  phase: GamePhase;
  mapId: MapId;
  winnerId: string | null;
  matchTime: number;
  zone: DangerZoneState;
  activeChaos: ActiveChaosEvent | null;
  lavaPools: Array<{
    id: string;
    phase: LavaPool['phase'];
    timer: number;
  }>;
  meteors: MeteorTelegraph[];
  supplyDrops: SupplyDropTelegraph[];
  players: CompactPlayerSnapshot[];
  projectiles: Array<{
    id: string;
    ownerId: string;
    weapon: WeaponId;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: string;
    glow: string;
    life: number;
    maxLife: number;
    splashRadius: number;
  }>;
  grenades: Array<{
    id: string;
    ownerId: string;
    x: number;
    y: number;
    z: number;
    fuse: number;
    maxFuse: number;
    rotation: number;
  }>;
  pickups: Array<{
    id: string;
    type: PickupType;
    x: number;
    y: number;
    active: boolean;
  }>;
  crates: Array<{
    id: string;
    hp: number;
    hitFlash: number;
  }>;
}

export interface GameEventMessage {
  kind:
    | 'shot'
    | 'hit'
    | 'explosion'
    | 'pickup'
    | 'kill'
    | 'dash'
    | 'boost'
    | 'crate_break'
    | 'match_start'
    | 'match_over'
    | 'rematch'
    | 'beam'
    | 'grenade_throw'
    | 'grenade_bounce'
    | 'announcement'
    | 'emote'
    | 'zone_damage'
    | 'level_up';
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  fromX?: number;
  fromY?: number;
  weapon?: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor';
  damage?: number;
  isShield?: boolean;
  killerId?: string;
  killerName?: string;
  killerColor?: string;
  victimId?: string;
  victimName?: string;
  victimColor?: string;
  pickupType?: PickupType;
  targetId?: string;
  winnerId?: string;
  color?: string;
  glow?: string;
  radius?: number;
  announcerType?: AnnouncerType;
  title?: string;
  subtitle?: string;
  emote?: EmoteType;
  level?: number;
}

export type NetMessage =
  | { type: 'hello'; name: string; heroId: HeroId; deviceType?: DeviceType }
  | {
      type: 'welcome';
      playerId: string;
      roomCode: string;
      lobby: LobbyMember[];
      phase: GamePhase;
      mapId: MapId;
    }
  | { type: 'room_full' }
  | { type: 'lobby_update'; lobby: LobbyMember[]; phase: GamePhase; mapId: MapId }
  | { type: 'start_match'; mapId: MapId }
  | { type: 'rematch'; mapId: MapId }
  | { type: 'input'; payload: InputPayload }
  | { type: 'emote'; emote: EmoteType }
  | { type: 'select_perk'; perk: PerkId }
  | { type: 'snapshot'; data: WorldSnapshot }
  | { type: 'event'; event: GameEventMessage }
  | { type: 'kick_to_lobby' };

export interface HudSnapshot {
  phase: GamePhase;
  mapId: MapId;
  localId: string;
  roomCode: string;
  role: NetworkRole;
  winnerId: string | null;
  matchTime: number;
  players: Array<{
    id: string;
    name: string;
    heroId: HeroId;
    color: string;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    kills: number;
    deaths: number;
    accuracy: number;
    level: number;
    mvpScore: number;
    alive: boolean;
    respawnTimer: number;
    isHost: boolean;
    isBot?: boolean;
    deviceType?: DeviceType;
    outsideZone?: boolean;
  }>;
  localWeapon: WeaponId;
  localUnlockedWeapons: WeaponId[];
  localMag: number;
  localMagMax: number;
  localReserve: number;
  localReloading: boolean;
  localReloadProgress: number;
  localDashCooldown: number;
  localDashMaxCooldown: number;
  localGrenadeCooldown: number;
  localGrenadeMaxCooldown: number;
  localHp: number;
  localMaxHp: number;
  localShield: number;
  localMaxShield: number;
  localXp: number;
  localNextLevelXp: number;
  localLevel: number;
  localPerks: PerkId[];
  localPendingPerkChoices: PerkId[];
  localAlive: boolean;
  localRespawnTimer: number;
  localKills: number;
  localOutsideZone: boolean;
  zoneRadius: number;
  zoneStage: number;
  activeChaos: ActiveChaosEvent | null;
  announcement: AnnouncementBanner | null;
  killFeed: KillFeedEntry[];
}
