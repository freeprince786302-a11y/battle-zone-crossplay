export type HeroId = 'commando' | 'cyborg' | 'shadow' | 'medic' | 'pyro' | 'volt';

export type WeaponId =
  | 'rifle'
  | 'shotgun'
  | 'flamethrower'
  | 'plasma'
  | 'lightning'
  | 'rocket'
  | 'railgun';

export type MapId = 'neon' | 'lava' | 'space' | 'cyber' | 'sky';

export type MatchMode = 'ffa' | 'tdm' | 'koth' | 'last_stand' | 'gun_game' | 'zombie';

export type MutatorId =
  | 'none'
  | 'one_shot'
  | 'bouncing'
  | 'double_speed'
  | 'vampire_all'
  | 'black_hole'
  | 'random';

export type ActiveMutatorId = Exclude<MutatorId, 'random'>;

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type BotPersonality = 'rusher' | 'sniper' | 'brawler' | 'balanced';

export type SkinId = 'default' | 'gold' | 'shadow_ops' | 'nova' | 'crimson';

export type TrailId = 'default' | 'cyan' | 'gold' | 'plasma' | 'emerald' | 'rose';

export type KillEffectId = 'default' | 'electric' | 'starburst' | 'nova' | 'ember';

export type GamePhase = 'LOBBY' | 'STAGING' | 'PLAYING' | 'GAME_OVER';

export type NetworkRole = 'none' | 'host' | 'guest' | 'practice';

export type GameMode = 'online' | 'solo';

export type DeviceType = 'pc' | 'mob';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type TeamId = 0 | 1;

export type PickupType =
  | 'health'
  | 'shield'
  | 'ammo'
  | 'weapon_rocket'
  | 'weapon_railgun'
  | 'weapon_flamethrower'
  | 'weapon_lightning';

export type EmoteType =
  | 'cool'
  | 'fire'
  | 'laugh'
  | 'gg'
  | 'nice'
  | 'help'
  | 'wait'
  | 'rush';

export type AnnouncerType =
  | 'FIRST_BLOOD'
  | 'DOUBLE_KILL'
  | 'TRIPLE_KILL'
  | 'KILLING_SPREE'
  | 'RAMPAGE'
  | 'UNSTOPPABLE'
  | 'GODLIKE'
  | 'SUPPLY_DROP'
  | 'OVERDRIVE'
  | 'METEOR_STRIKE'
  | 'LOW_GRAVITY'
  | 'MIRROR_CONTROLS'
  | 'GIANT_BULLETS'
  | 'INVISIBLE'
  | 'BOMB_RAIN'
  | 'REGEN_ZONE'
  | 'COMEBACK'
  | 'WAVE_CLEAR'
  | 'ULTIMATE'
  | 'LEVEL_UP'
  | 'BOSS_INCOMING';

export type ChaosEventType =
  | 'SUPPLY_DROP'
  | 'OVERDRIVE'
  | 'METEOR_STRIKE'
  | 'LOW_GRAVITY'
  | 'MIRROR_CONTROLS'
  | 'GIANT_BULLETS'
  | 'INVISIBLE'
  | 'BOMB_RAIN'
  | 'REGEN_ZONE';

export type PerkId =
  | 'vampire'
  | 'mega_shield'
  | 'swift_dash'
  | 'boom_radius'
  | 'rapid_fire'
  | 'heavy_rounds'
  | 'chain_lightning'
  | 'soul_harvest';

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

export interface MatchModeSpec {
  id: MatchMode;
  name: string;
  shortName: string;
  desc: string;
  accent: string;
  soloOnly?: boolean;
  targetLabel: string;
}

export interface MutatorSpec {
  id: MutatorId;
  name: string;
  desc: string;
  accent: string;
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
  isJump?: boolean;
}

export interface TeleporterPad {
  id: string;
  pairId: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  cooldown?: number;
}

export interface MovingWallState {
  id: string;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  w: number;
  h: number;
  axis: 'x' | 'y';
  range: number;
  speed: number;
  phase: number;
  color: string;
}

export interface KothZoneState {
  x: number;
  y: number;
  radius: number;
  ownerTeam: number | null;
  ownerId: string | null;
  contested: boolean;
  moveTimer: number;
}

export interface ShieldDome {
  id: string;
  ownerId: string;
  team: TeamId;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  isHealField?: boolean;
}

export interface MeteorTelegraph {
  id: string;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  isBomb?: boolean;
  ownerId?: string;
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
  abilityName: string;
  abilityDesc: string;
  abilityCooldown: number;
  ultName: string;
  ultDesc: string;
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
  isChain?: boolean;
  isFlame?: boolean;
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
  isBlackHole?: boolean;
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
  jagged?: boolean;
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

export interface MatchAward {
  label: string;
  playerId: string;
  playerName: string;
  value: string;
  color: string;
}

export interface ReplayPlayerPose {
  id: string;
  name: string;
  heroId: HeroId;
  x: number;
  y: number;
  aimAngle: number;
  alive: boolean;
  color: string;
  muzzle: boolean;
  weapon: WeaponId;
  skinId?: SkinId;
}

export interface ReplayProjPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
}

export interface ReplayFrame {
  t: number;
  players: ReplayPlayerPose[];
  projectiles: ReplayProjPose[];
}

export interface PlayerState {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  isBot?: boolean;
  isZombie?: boolean;
  zombieKind?: 'walker' | 'sprinter' | 'brute' | 'spitter' | 'boss';
  botPersonality?: BotPersonality;
  deviceType?: DeviceType;
  team: TeamId;
  skinId?: SkinId;
  trailId?: TrailId;
  killEffectId?: KillEffectId;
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
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  kothScore: number;
  gunGameTier: number;
  xp: number;
  nextLevelXp: number;
  level: number;
  perks: PerkId[];
  pendingPerkChoices: PerkId[];
  alive: boolean;
  eliminatedPermanent?: boolean;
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
  abilityCooldown: number;
  abilityMaxCooldown: number;
  ultCharge: number; // 0..100
  cloakTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  burnOwnerId?: string;
  slowTimer: number;
  stimTimer: number;
  comebackActive: boolean;
  teleportCooldown: number;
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
  bestStreak: number;
  survivalTime: number;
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
  botAbilityTimer?: number;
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
  bouncesLeft?: number;
  trailColor?: string;
  isFlame?: boolean;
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
  kind: 'spark' | 'smoke' | 'ring' | 'shell' | 'heal' | 'electric' | 'fire';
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
  weapon: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor' | 'ability' | 'burn';
  timestamp: number;
}

export interface LobbyMember {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  ready?: boolean;
  deviceType?: DeviceType;
  team?: TeamId;
  skinId?: SkinId;
  trailId?: TrailId;
  killEffectId?: KillEffectId;
}

export interface InputPayload {
  moveX: number;
  moveY: number;
  aimAngle: number;
  firing: boolean;
  dash: boolean;
  reload: boolean;
  throwGrenade: boolean;
  useAbility?: boolean;
  useUlt?: boolean;
  weapon: WeaponId;
  seq: number;
}

export interface CompactPlayerSnapshot {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  isBot?: boolean;
  isZombie?: boolean;
  deviceType?: DeviceType;
  team: TeamId;
  skinId?: SkinId;
  trailId?: TrailId;
  killEffectId?: KillEffectId;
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
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  kothScore: number;
  gunGameTier: number;
  xp: number;
  nextLevelXp: number;
  level: number;
  perks: PerkId[];
  pendingPerkChoices: PerkId[];
  alive: boolean;
  eliminatedPermanent?: boolean;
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
  abilityCooldown: number;
  abilityMaxCooldown: number;
  ultCharge: number;
  cloakTimer: number;
  burnTimer: number;
  slowTimer: number;
  stimTimer: number;
  comebackActive: boolean;
  grenadeCooldown: number;
  hitFlashTimer: number;
  healingInPod: boolean;
  outsideZone: boolean;
  activeEmote?: ActiveEmote | null;
  killStreak: number;
  bestStreak: number;
  survivalTime: number;
}

export interface WorldSnapshot {
  tick: number;
  phase: GamePhase;
  mapId: MapId;
  matchMode: MatchMode;
  mutator: ActiveMutatorId;
  winnerId: string | null;
  winnerTeam?: TeamId | null;
  teamKills: [number, number];
  kothZone: KothZoneState | null;
  zombieWave: number;
  matchTime: number;
  zone: DangerZoneState;
  activeChaos: ActiveChaosEvent | null;
  lavaPools: Array<{
    id: string;
    phase: LavaPool['phase'];
    timer: number;
  }>;
  movingWalls: Array<{ id: string; x: number; y: number }>;
  domes: ShieldDome[];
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
    trailColor?: string;
    isFlame?: boolean;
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
    isBlackHole?: boolean;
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
    | 'teleport'
    | 'ability'
    | 'ult'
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
  weapon?: WeaponId | 'grenade' | 'zone' | 'lava' | 'meteor' | 'ability' | 'burn';
  damage?: number;
  isShield?: boolean;
  killerId?: string;
  killerName?: string;
  killerColor?: string;
  killEffectId?: KillEffectId;
  victimId?: string;
  victimName?: string;
  victimColor?: string;
  pickupType?: PickupType;
  targetId?: string;
  winnerId?: string;
  winnerTeam?: TeamId | null;
  color?: string;
  glow?: string;
  radius?: number;
  jagged?: boolean;
  announcerType?: AnnouncerType;
  title?: string;
  subtitle?: string;
  emote?: EmoteType;
  level?: number;
}

export type NetMessage =
  | {
      type: 'hello';
      name: string;
      heroId: HeroId;
      deviceType?: DeviceType;
      skinId?: SkinId;
      trailId?: TrailId;
      killEffectId?: KillEffectId;
    }
  | {
      type: 'welcome';
      playerId: string;
      roomCode: string;
      lobby: LobbyMember[];
      phase: GamePhase;
      mapId: MapId;
      matchMode?: MatchMode;
      mutator?: MutatorId;
    }
  | { type: 'room_full' }
  | {
      type: 'lobby_update';
      lobby: LobbyMember[];
      phase: GamePhase;
      mapId: MapId;
      matchMode?: MatchMode;
      mutator?: MutatorId;
    }
  | { type: 'start_match'; mapId: MapId; matchMode?: MatchMode; mutator?: ActiveMutatorId }
  | { type: 'rematch'; mapId: MapId; matchMode?: MatchMode; mutator?: ActiveMutatorId }
  | { type: 'input'; payload: InputPayload }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'emote'; emote: EmoteType }
  | { type: 'select_perk'; perk: PerkId }
  | { type: 'snapshot'; data: WorldSnapshot }
  | { type: 'event'; event: GameEventMessage }
  | { type: 'kick_to_lobby' };

export interface HudSnapshot {
  phase: GamePhase;
  mapId: MapId;
  matchMode: MatchMode;
  mutator: ActiveMutatorId;
  localId: string;
  roomCode: string;
  role: NetworkRole;
  winnerId: string | null;
  winnerTeam: TeamId | null;
  teamKills: [number, number];
  kothOwnerTeam: number | null;
  kothContested: boolean;
  zombieWave: number;
  zombiesRemaining: number;
  bossName?: string | null;
  bossHp?: number;
  bossMaxHp?: number;
  matchTime: number;
  matchAwards: MatchAward[];
  hasReplay: boolean;
  replaying: boolean;
  players: Array<{
    id: string;
    name: string;
    heroId: HeroId;
    color: string;
    team: TeamId;
    skinId?: SkinId;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    kills: number;
    deaths: number;
    damageDealt: number;
    kothScore: number;
    gunGameTier: number;
    accuracy: number;
    level: number;
    mvpScore: number;
    bestStreak: number;
    survivalTime: number;
    alive: boolean;
    eliminatedPermanent?: boolean;
    respawnTimer: number;
    isHost: boolean;
    isBot?: boolean;
    deviceType?: DeviceType;
    outsideZone?: boolean;
    comebackActive?: boolean;
  }>;
  localHeroId: HeroId;
  localWeapon: WeaponId;
  localUnlockedWeapons: WeaponId[];
  localMag: number;
  localMagMax: number;
  localReserve: number;
  localReloading: boolean;
  localReloadProgress: number;
  localDashCooldown: number;
  localDashMaxCooldown: number;
  localAbilityCooldown: number;
  localAbilityMaxCooldown: number;
  localUltCharge: number;
  localGrenadeCooldown: number;
  localGrenadeMaxCooldown: number;
  localComebackActive: boolean;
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
