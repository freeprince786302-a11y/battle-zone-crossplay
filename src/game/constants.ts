import {
  BoostPad,
  DangerZoneState,
  EmoteType,
  HealthPod,
  HeroId,
  HeroSpec,
  LavaPool,
  MapId,
  MapSpec,
  PerkId,
  PerkSpec,
  Pickup,
  SupplyCrate,
  WallRect,
  WeaponId,
  WeaponSpec,
} from './types';

export const ARENA_WIDTH = 1400;
export const ARENA_HEIGHT = 1000;
export const PLAYER_RADIUS = 20;
export const WIN_KILLS = 10;
export const MAX_PLAYERS = 4;
export const RESPAWN_SECONDS = 3.0;
export const SPAWN_SHIELD_SECONDS = 2.0;
export const BASE_PLAYER_SPEED = 275;
export const DASH_SPEED = 780;
export const DASH_DURATION = 0.16;
export const DASH_COOLDOWN = 2.2;
export const GRENADE_COOLDOWN = 6.5;
export const GRENADE_FUSE = 1.45;
export const GRENADE_SPEED = 560;
export const GRENADE_SPLASH = 120;
export const GRENADE_DAMAGE = 76;
export const AUTO_AIM_RANGE = 490;
export const AUTO_AIM_HALF_ANGLE = 0.44;
export const PICKUP_RADIUS = 23;
export const PICKUP_RESPAWN_SECONDS = 14;
export const HEAVY_PICKUP_RESPAWN_SECONDS = 24;
export const CRATE_RESPAWN_SECONDS = 22;

export const CHAOS_EVENT_FIRST_DELAY = 22;
export const CHAOS_EVENT_INTERVAL = 35;
export const OVERDRIVE_DURATION = 12;
export const METEOR_STRIKE_DURATION = 8.5;

export const EMOTE_DURATION = 2.4;
export const EMOTE_MAP: Record<EmoteType, { label: string; display: string; color: string }> = {
  cool: { label: 'Cool', display: '😎', color: '#38bdf8' },
  fire: { label: 'Fire', display: '🔥', color: '#fb923c' },
  laugh: { label: 'Laugh', display: '😂', color: '#facc15' },
  gg: { label: 'GG', display: 'GG', color: '#34d399' },
};
export const EMOTE_ORDER: EmoteType[] = ['cool', 'fire', 'laugh', 'gg'];

export const PEER_PREFIX = 'bzm-arena-v1-';
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const ICE_SERVERS: RTCIceServer[] = (() => {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  if (turnUrl) {
    const urls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const turnServer: RTCIceServer = { urls: urls.length === 1 ? urls[0] : urls };
      const turnUser = (import.meta.env.VITE_TURN_USER as string | undefined)?.trim();
      const turnPass = (import.meta.env.VITE_TURN_PASS as string | undefined)?.trim();
      if (turnUser) turnServer.username = turnUser;
      if (turnPass) turnServer.credential = turnPass;
      servers.push(turnServer);
    }
  }
  return servers;
})();

export const MAPS: Record<MapId, MapSpec> = {
  neon: {
    id: 'neon',
    name: 'Neon Grid',
    shortDesc: 'Balanced cyber-arena',
    accent: '#22d3ee',
    hazardLabel: 'Standard',
  },
  lava: {
    id: 'lava',
    name: 'Lava Foundry',
    shortDesc: 'Erupting magma pools',
    accent: '#f97316',
    hazardLabel: 'Lava Hazard',
  },
  space: {
    id: 'space',
    name: 'Space Station',
    shortDesc: 'Orbital boost pads',
    accent: '#a78bfa',
    hazardLabel: 'Boost Pads',
  },
};

export const MAP_LIST: MapSpec[] = [MAPS.neon, MAPS.lava, MAPS.space];

export const PERKS: Record<PerkId, PerkSpec> = {
  vampire: {
    id: 'vampire',
    name: 'Vampire Rounds',
    desc: 'Heal 20% of damage dealt',
    color: '#fb7185',
  },
  mega_shield: {
    id: 'mega_shield',
    name: 'Mega Shield',
    desc: '+40 Max Shield & full refill',
    color: '#38bdf8',
  },
  swift_dash: {
    id: 'swift_dash',
    name: 'Swift Dash',
    desc: '-35% Dash CD & +12% Speed',
    color: '#22d3ee',
  },
  boom_radius: {
    id: 'boom_radius',
    name: 'Boom Radius',
    desc: '+35% Blast size & +20% power',
    color: '#fb923c',
  },
  rapid_fire: {
    id: 'rapid_fire',
    name: 'Rapid Fire',
    desc: '+22% faster fire rate',
    color: '#fbbf24',
  },
  heavy_rounds: {
    id: 'heavy_rounds',
    name: 'Heavy Rounds',
    desc: '+18% damage on all guns',
    color: '#c084fc',
  },
};

export const PERK_IDS: PerkId[] = Object.keys(PERKS) as PerkId[];

export function getLevelXpRequired(level: number): number {
  return 60 + (level - 1) * 50;
}

export const HEROES: Record<HeroId, HeroSpec> = {
  commando: {
    id: 'commando',
    name: 'Neon Commando',
    role: 'Assault',
    color: '#22d3ee',
    accent: '#67e8f9',
    darkTint: '#083344',
    avatar: '/src/assets/images/hero_commando_1797840257969.jpg',
    speedBonus: 1.0,
    maxHp: 100,
    maxShield: 50,
    traitLabel: 'Balanced Armor',
  },
  cyborg: {
    id: 'cyborg',
    name: 'Cyborg',
    role: 'Heavy',
    color: '#f59e0b',
    accent: '#fcd34d',
    darkTint: '#451a03',
    avatar: '/src/assets/images/hero_cyborg_1797840258188.jpg',
    speedBonus: 0.94,
    maxHp: 120,
    maxShield: 60,
    traitLabel: '+20 Max HP',
  },
  shadow: {
    id: 'shadow',
    name: 'Shadow',
    role: 'Recon',
    color: '#c084fc',
    accent: '#e9d5ff',
    darkTint: '#3b0764',
    avatar: '/src/assets/images/hero_shadow_1797840257785.jpg',
    speedBonus: 1.1,
    maxHp: 90,
    maxShield: 50,
    traitLabel: '+10% Move Speed',
  },
  medic: {
    id: 'medic',
    name: 'Medic',
    role: 'Support',
    color: '#34d399',
    accent: '#6ee7b7',
    darkTint: '#064e3b',
    avatar: '/src/assets/images/hero_medic_1797840260996.jpg',
    speedBonus: 1.02,
    maxHp: 105,
    maxShield: 55,
    traitLabel: 'Fast Pod Regen',
  },
};

export const HERO_LIST: HeroSpec[] = [
  HEROES.commando,
  HEROES.cyborg,
  HEROES.shadow,
  HEROES.medic,
];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: 'rifle',
    name: 'Assault Rifle',
    shortName: 'AR-7',
    color: '#38bdf8',
    glow: '#0ea5e9',
    damage: 15,
    fireRate: 0.14,
    projectileSpeed: 880,
    pellets: 1,
    spread: 0.04,
    magSize: 24,
    reserveMax: 120,
    reloadTime: 1.15,
    radius: 5,
    range: 700,
    splashRadius: 0,
    knockback: 90,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    shortName: 'SG-X',
    color: '#fbbf24',
    glow: '#f59e0b',
    damage: 11,
    fireRate: 0.62,
    projectileSpeed: 760,
    pellets: 6,
    spread: 0.34,
    magSize: 6,
    reserveMax: 36,
    reloadTime: 1.35,
    radius: 4.5,
    range: 340,
    splashRadius: 0,
    knockback: 210,
  },
  plasma: {
    id: 'plasma',
    name: 'Plasma Gun',
    shortName: 'PL-9',
    color: '#e879f9',
    glow: '#a855f7',
    damage: 44,
    fireRate: 0.78,
    projectileSpeed: 540,
    pellets: 1,
    spread: 0.02,
    magSize: 8,
    reserveMax: 40,
    reloadTime: 1.5,
    radius: 11,
    range: 640,
    splashRadius: 72,
    knockback: 280,
  },
  rocket: {
    id: 'rocket',
    name: 'Rocket Launcher',
    shortName: 'RL-8',
    color: '#fb923c',
    glow: '#ea580c',
    damage: 78,
    fireRate: 1.05,
    projectileSpeed: 520,
    pellets: 1,
    spread: 0.015,
    magSize: 3,
    reserveMax: 9,
    reloadTime: 1.75,
    radius: 9,
    range: 760,
    splashRadius: 110,
    knockback: 380,
    isHeavy: true,
  },
  railgun: {
    id: 'railgun',
    name: 'Sniper Railgun',
    shortName: 'SR-1',
    color: '#67e8f9',
    glow: '#06b6d4',
    damage: 72,
    fireRate: 1.15,
    projectileSpeed: 2400,
    pellets: 1,
    spread: 0,
    magSize: 4,
    reserveMax: 12,
    reloadTime: 1.65,
    radius: 4,
    range: 960,
    splashRadius: 0,
    knockback: 300,
    isHeavy: true,
    isHitscan: true,
  },
};

export const BASE_WEAPON_ORDER: WeaponId[] = ['rifle', 'shotgun', 'plasma'];
export const ALL_WEAPON_ORDER: WeaponId[] = ['rifle', 'shotgun', 'plasma', 'rocket', 'railgun'];

export const ARENA_BG_IMAGE = '/src/assets/images/lobby_arena_bg_1797840260625.jpg';

export const SPAWN_POINTS: Array<{ x: number; y: number }> = [
  { x: 140, y: 140 },
  { x: ARENA_WIDTH - 140, y: ARENA_HEIGHT - 140 },
  { x: ARENA_WIDTH - 140, y: 140 },
  { x: 140, y: ARENA_HEIGHT - 140 },
  { x: ARENA_WIDTH / 2, y: 110 },
  { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT - 110 },
  { x: 130, y: ARENA_HEIGHT / 2 },
  { x: ARENA_WIDTH - 130, y: ARENA_HEIGHT / 2 },
];

export const ARENA_WALLS: WallRect[] = [
  { id: 'w-tl-1', x: 240, y: 210, w: 150, h: 30, kind: 'metal' },
  { id: 'w-tl-2', x: 240, y: 240, w: 30, h: 100, kind: 'metal' },

  { id: 'w-tr-1', x: ARENA_WIDTH - 390, y: 210, w: 150, h: 30, kind: 'metal' },
  { id: 'w-tr-2', x: ARENA_WIDTH - 270, y: 240, w: 30, h: 100, kind: 'metal' },

  { id: 'w-bl-1', x: 240, y: ARENA_HEIGHT - 240, w: 150, h: 30, kind: 'metal' },
  { id: 'w-bl-2', x: 240, y: ARENA_HEIGHT - 340, w: 30, h: 100, kind: 'metal' },

  { id: 'w-br-1', x: ARENA_WIDTH - 390, y: ARENA_HEIGHT - 240, w: 150, h: 30, kind: 'metal' },
  { id: 'w-br-2', x: ARENA_WIDTH - 270, y: ARENA_HEIGHT - 340, w: 30, h: 100, kind: 'metal' },

  { id: 'e-top', x: 560, y: 315, w: 280, h: 20, kind: 'energy', color: '#22d3ee' },
  { id: 'e-bot', x: 560, y: ARENA_HEIGHT - 335, w: 280, h: 20, kind: 'energy', color: '#22d3ee' },
  { id: 'e-left', x: 430, y: 420, w: 20, h: 160, kind: 'energy', color: '#34d399' },
  { id: 'e-right', x: ARENA_WIDTH - 450, y: 420, w: 20, h: 160, kind: 'energy', color: '#34d399' },

  { id: 'w-mid-l', x: 645, y: 472, w: 110, h: 56, kind: 'metal' },

  { id: 'w-flank-l', x: 150, y: 470, w: 34, h: 110, kind: 'metal' },
  { id: 'w-flank-r', x: ARENA_WIDTH - 184, y: 470, w: 34, h: 110, kind: 'metal' },
];

export const HEALTH_PODS: HealthPod[] = [
  { id: 'pod-left', x: 350, y: 500, radius: 46, healPerSec: 18, active: true },
  { id: 'pod-right', x: ARENA_WIDTH - 350, y: 500, radius: 46, healPerSec: 18, active: true },
];

export function createInitialLavaPools(mapId: MapId): LavaPool[] {
  if (mapId !== 'lava') return [];
  return [
    { id: 'lava-1', x: 525, y: 215, radius: 68, phase: 'idle', timer: 3.5, cycleOffset: 0 },
    { id: 'lava-2', x: ARENA_WIDTH - 525, y: 215, radius: 68, phase: 'idle', timer: 7.0, cycleOffset: 3.5 },
    { id: 'lava-3', x: 525, y: ARENA_HEIGHT - 215, radius: 68, phase: 'idle', timer: 10.0, cycleOffset: 6.5 },
    { id: 'lava-4', x: ARENA_WIDTH - 525, y: ARENA_HEIGHT - 215, radius: 68, phase: 'idle', timer: 5.0, cycleOffset: 1.5 },
  ];
}

export function createBoostPads(mapId: MapId): BoostPad[] {
  if (mapId !== 'space') return [];
  return [
    { id: 'boost-top', x: 640, y: 120, w: 120, h: 52, dirX: 1, dirY: 0, force: 940 },
    { id: 'boost-bot', x: 640, y: ARENA_HEIGHT - 172, w: 120, h: 52, dirX: -1, dirY: 0, force: 940 },
    { id: 'boost-left', x: 240, y: 445, w: 52, h: 110, dirX: 0, dirY: -1, force: 940 },
    { id: 'boost-right', x: ARENA_WIDTH - 292, y: 445, w: 52, h: 110, dirX: 0, dirY: 1, force: 940 },
  ];
}

export function createInitialZone(): DangerZoneState {
  const ox = (Math.random() - 0.5) * 140;
  const oy = (Math.random() - 0.5) * 100;
  return {
    centerX: ARENA_WIDTH / 2 + ox,
    centerY: ARENA_HEIGHT / 2 + oy,
    radius: 900,
    targetRadius: 195,
    minRadius: 195,
    stage: 1,
    active: true,
    damagePerSec: 8,
  };
}

export function createInitialCrates(): SupplyCrate[] {
  return [
    { id: 'crate-1', x: 520, y: 200, size: 42, hp: 50, maxHp: 50, respawnTimer: 0, hitFlash: 0 },
    { id: 'crate-2', x: ARENA_WIDTH - 520, y: 200, size: 42, hp: 50, maxHp: 50, respawnTimer: 0, hitFlash: 0 },
    { id: 'crate-3', x: 520, y: ARENA_HEIGHT - 200, size: 42, hp: 50, maxHp: 50, respawnTimer: 0, hitFlash: 0 },
    { id: 'crate-4', x: ARENA_WIDTH - 520, y: ARENA_HEIGHT - 200, size: 42, hp: 50, maxHp: 50, respawnTimer: 0, hitFlash: 0 },
    { id: 'crate-5', x: 560, y: 500, size: 40, hp: 50, maxHp: 50, respawnTimer: 0, hitFlash: 0 },
    { id: 'crate-6', x: ARENA_WIDTH - 560, y: 500, size: 40, hp: 50, maxHp: 50, respawnTimer: 0, hitFlash: 0 },
  ];
}

export function createInitialPickups(): Pickup[] {
  return [
    { id: 'pk-h1', type: 'health', x: 700, y: 170, active: true, respawnTimer: 0, bobPhase: 0 },
    { id: 'pk-h2', type: 'health', x: 700, y: ARENA_HEIGHT - 170, active: true, respawnTimer: 0, bobPhase: 1.5 },
    { id: 'pk-s1', type: 'shield', x: 700, y: 395, active: true, respawnTimer: 0, bobPhase: 0.8 },
    { id: 'pk-s2', type: 'shield', x: 700, y: ARENA_HEIGHT - 395, active: true, respawnTimer: 0, bobPhase: 2.3 },
    { id: 'pk-a1', type: 'ammo', x: 350, y: 310, active: true, respawnTimer: 0, bobPhase: 1.1 },
    { id: 'pk-a2', type: 'ammo', x: ARENA_WIDTH - 350, y: ARENA_HEIGHT - 310, active: true, respawnTimer: 0, bobPhase: 2.9 },
    { id: 'pk-a3', type: 'ammo', x: ARENA_WIDTH - 350, y: 310, active: true, respawnTimer: 0, bobPhase: 0.4 },
    { id: 'pk-a4', type: 'ammo', x: 350, y: ARENA_HEIGHT - 310, active: true, respawnTimer: 0, bobPhase: 2.0 },
    { id: 'pk-w-rocket', type: 'weapon_rocket', x: 525, y: 405, active: true, respawnTimer: 0, bobPhase: 0.5 },
    { id: 'pk-w-rail', type: 'weapon_railgun', x: ARENA_WIDTH - 525, y: ARENA_HEIGHT - 405, active: true, respawnTimer: 0, bobPhase: 1.8 },
  ];
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function createInitialAmmo() {
  return {
    mag: {
      rifle: WEAPONS.rifle.magSize,
      shotgun: WEAPONS.shotgun.magSize,
      plasma: WEAPONS.plasma.magSize,
      rocket: WEAPONS.rocket.magSize,
      railgun: WEAPONS.railgun.magSize,
    },
    reserve: {
      rifle: WEAPONS.rifle.reserveMax,
      shotgun: WEAPONS.shotgun.reserveMax,
      plasma: WEAPONS.plasma.reserveMax,
      rocket: WEAPONS.rocket.reserveMax,
      railgun: WEAPONS.railgun.reserveMax,
    },
  };
}
