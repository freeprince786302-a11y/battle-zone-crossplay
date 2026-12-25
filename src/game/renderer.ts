import {
  ARENA_HEIGHT,
  ARENA_WALLS,
  ARENA_WIDTH,
  EMOTE_MAP,
  HEALTH_PODS,
  HEROES,
  PLAYER_RADIUS,
  SPAWN_POINTS,
  WEAPONS,
} from './constants';
import { HERO_SKINS } from './progression';
import {
  ActiveChaosEvent,
  ActiveMutatorId,
  BeamEffect,
  BoostPad,
  DangerZoneState,
  DirectionalDamage,
  FloatingText,
  GraphicsQuality,
  GrenadeEntity,
  HealthPod,
  KothZoneState,
  LavaPool,
  MapId,
  MatchMode,
  MeteorTelegraph,
  MovingWallState,
  Particle,
  Pickup,
  PlayerState,
  Projectile,
  ShieldDome,
  SupplyCrate,
  SupplyDropTelegraph,
  TeleporterPad,
  WallRect,
} from './types';

const HIT_MARKER_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const SPAWN_COLORS = ['#22d3ee', '#f59e0b', '#c084fc', '#34d399'];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export interface RenderState {
  mapId: MapId;
  matchMode: MatchMode;
  activeMutator: ActiveMutatorId;
  quality: GraphicsQuality;
  players: PlayerState[];
  localId: string;
  projectiles: Projectile[];
  grenades: GrenadeEntity[];
  beams: BeamEffect[];
  pickups: Pickup[];
  crates: SupplyCrate[];
  lavaPools: LavaPool[];
  boostPads: BoostPad[];
  teleporters: TeleporterPad[];
  movingWalls: MovingWallState[];
  domes: ShieldDome[];
  kothZone: KothZoneState | null;
  zombieWave: number;
  meteors: MeteorTelegraph[];
  supplyDrops: SupplyDropTelegraph[];
  activeChaos: ActiveChaosEvent | null;
  particles: Particle[];
  floatingTexts: FloatingText[];
  zone: DangerZoneState;
  time: number;
  cameraX: number;
  cameraY: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
  autoAimTargetId: string | null;
  damageFlash: number;
  outsideZone: boolean;
  hitMarkerTimer: number;
  hitMarkerKill: boolean;
  dirDamage: DirectionalDamage[];
  safeLeft?: number;
  safeTop?: number;
  replaying?: boolean;
}

export class ArenaRenderer {
  private floorCaches: Partial<Record<MapId, HTMLCanvasElement>> = {};
  private metalWallCaches: Partial<Record<MapId, HTMLCanvasElement>> = {};
  private glowSprites = new Map<string, HTMLCanvasElement>();

  constructor() {
    this.getFloorCache('neon');
    this.getMetalWallCache('neon');
  }

  private getGlowSprite(color: string): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const cached = this.glowSprites.get(color);
    if (cached) return cached;
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d');
    if (!gctx) return null;
    const r = size / 2;
    const grad = gctx.createRadialGradient(r, r, 1, r, r, r);
    grad.addColorStop(0, `${color}aa`);
    grad.addColorStop(0.45, `${color}44`);
    grad.addColorStop(1, `${color}00`);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    this.glowSprites.set(color, c);
    return c;
  }

  private getMetalWallCache(mapId: MapId): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    if (this.metalWallCaches[mapId]) return this.metalWallCaches[mapId]!;

    const c = document.createElement('canvas');
    c.width = ARENA_WIDTH;
    c.height = ARENA_HEIGHT;
    const wctx = c.getContext('2d');
    if (!wctx) return null;

    for (let i = 0; i < ARENA_WALLS.length; i++) {
      const wall = ARENA_WALLS[i];
      if (wall.kind !== 'metal') continue;
      this.paintStaticMetalWall(wctx, wall, mapId);
    }

    this.metalWallCaches[mapId] = c;
    return c;
  }

  private paintStaticMetalWall(ctx: CanvasRenderingContext2D, wall: WallRect, mapId: MapId): void {
    const grad = ctx.createLinearGradient(wall.x, wall.y, wall.x, wall.y + wall.h);
    if (mapId === 'lava') {
      grad.addColorStop(0, '#574643');
      grad.addColorStop(0.5, '#3d2f2d');
      grad.addColorStop(1, '#261b1a');
    } else if (mapId === 'space') {
      grad.addColorStop(0, '#64748b');
      grad.addColorStop(0.5, '#475569');
      grad.addColorStop(1, '#1e293b');
    } else if (mapId === 'cyber') {
      grad.addColorStop(0, '#584073');
      grad.addColorStop(0.5, '#3b2952');
      grad.addColorStop(1, '#201530');
    } else if (mapId === 'sky') {
      grad.addColorStop(0, '#647f9e');
      grad.addColorStop(0.5, '#445d78');
      grad.addColorStop(1, '#223347');
    } else {
      grad.addColorStop(0, '#475569');
      grad.addColorStop(0.5, '#334155');
      grad.addColorStop(1, '#1e293b');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(wall.x, wall.y, wall.w, wall.h, 5);
    ctx.fill();

    ctx.strokeStyle =
      mapId === 'lava'
        ? '#785f59'
        : mapId === 'cyber'
        ? '#8b68ab'
        : mapId === 'sky'
        ? '#7fa3c9'
        : '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(wall.x + 1, wall.y + 1, wall.w - 2, wall.h - 2);

    if (wall.w > 24 && wall.h > 24) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.fillRect(wall.x + 6, wall.y + 6, wall.w - 12, wall.h - 12);
    }

    ctx.fillStyle =
      mapId === 'lava'
        ? 'rgba(251, 146, 60, 0.55)'
        : mapId === 'space'
        ? 'rgba(167, 139, 250, 0.55)'
        : mapId === 'cyber'
        ? 'rgba(232, 121, 249, 0.55)'
        : mapId === 'sky'
        ? 'rgba(125, 211, 252, 0.58)'
        : 'rgba(56, 189, 248, 0.45)';
    if (wall.w >= wall.h) {
      ctx.fillRect(wall.x + 10, wall.y + 3, 18, 2.5);
      ctx.fillRect(wall.x + wall.w - 28, wall.y + 3, 18, 2.5);
    } else {
      ctx.fillRect(wall.x + 3, wall.y + 10, 2.5, 18);
      ctx.fillRect(wall.x + 3, wall.y + wall.h - 28, 2.5, 18);
    }
  }

  private getFloorCache(mapId: MapId): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    if (this.floorCaches[mapId]) return this.floorCaches[mapId]!;

    const c = document.createElement('canvas');
    c.width = ARENA_WIDTH;
    c.height = ARENA_HEIGHT;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (mapId === 'lava') {
      this.paintLavaFloor(ctx);
    } else if (mapId === 'space') {
      this.paintSpaceFloor(ctx);
    } else if (mapId === 'cyber') {
      this.paintCyberFloor(ctx);
    } else if (mapId === 'sky') {
      this.paintSkyFloor(ctx);
    } else {
      this.paintNeonFloor(ctx);
    }

    // Soft layered drop shadows + tight contact shadow beneath static metal walls
    this.paintBakedWallShadows(ctx, mapId);

    // Pre-bake physically integrated health pod base discs
    for (let i = 0; i < HEALTH_PODS.length; i++) {
      const pod = HEALTH_PODS[i];
      const halo = ctx.createRadialGradient(pod.x, pod.y, pod.radius * 0.5, pod.x, pod.y, pod.radius * 1.9);
      halo.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
      halo.addColorStop(0.55, 'rgba(16, 185, 129, 0.05)');
      halo.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Recessed outer housing shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius + 5, 0, Math.PI * 2);
      ctx.fill();

      // Brushed inner disc
      const padGrad = ctx.createRadialGradient(
        pod.x - pod.radius * 0.25,
        pod.y - pod.radius * 0.25,
        4,
        pod.x,
        pod.y,
        pod.radius
      );
      padGrad.addColorStop(0, '#14302e');
      padGrad.addColorStop(0.75, '#0d2121');
      padGrad.addColorStop(1, '#071414');
      ctx.fillStyle = padGrad;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle inner mounting ring + bolts
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius - 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      for (let b = 0; b < 6; b++) {
        const ang = (b * Math.PI) / 3 + Math.PI / 6;
        ctx.beginPath();
        ctx.arc(
          pod.x + Math.cos(ang) * (pod.radius - 3.5),
          pod.y + Math.sin(ang) * (pod.radius - 3.5),
          1.3,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    this.floorCaches[mapId] = c;
    return c;
  }

  private paintBakedWallShadows(ctx: CanvasRenderingContext2D, mapId: MapId): void {
    const tint = mapId === 'lava' ? '12, 4, 2' : mapId === 'space' ? '4, 6, 18' : '2, 6, 18';
    const layers = [
      { ox: 14, oy: 18, pad: 8, alpha: 0.06, r: 10 },
      { ox: 11, oy: 14, pad: 6, alpha: 0.08, r: 9 },
      { ox: 8, oy: 11, pad: 4, alpha: 0.11, r: 8 },
      { ox: 6, oy: 8, pad: 2, alpha: 0.15, r: 7 },
      { ox: 3, oy: 5, pad: 1, alpha: 0.2, r: 6 },
    ];

    for (let i = 0; i < ARENA_WALLS.length; i++) {
      const wall = ARENA_WALLS[i];
      if (wall.kind !== 'metal') continue;

      for (let l = 0; l < layers.length; l++) {
        const layer = layers[l];
        ctx.fillStyle = `rgba(${tint}, ${layer.alpha})`;
        drawRoundedRectPath(
          ctx,
          wall.x + layer.ox - layer.pad * 0.5,
          wall.y + layer.oy - layer.pad * 0.5,
          wall.w + layer.pad,
          wall.h + layer.pad,
          layer.r
        );
        ctx.fill();
      }

      // Tight contact ambient-occlusion shadow where wall meets floor
      ctx.fillStyle = `rgba(${tint}, 0.52)`;
      drawRoundedRectPath(ctx, wall.x - 1.5, wall.y - 1, wall.w + 4.5, wall.h + 4.5, 6);
      ctx.fill();

      ctx.strokeStyle = `rgba(${tint}, 0.42)`;
      ctx.lineWidth = 2;
      drawRoundedRectPath(ctx, wall.x - 0.5, wall.y - 0.5, wall.w + 2, wall.h + 2, 5);
      ctx.stroke();
    }
  }

  private paintNeonFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      120,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.68
    );
    baseGrad.addColorStop(0, '#131f31');
    baseGrad.addColorStop(0.58, '#0c1424');
    baseGrad.addColorStop(1, '#070c17');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle organic moss/turf undertones beneath weathered decking
    const grassZones = [
      { x: 180, y: 170, rx: 190, ry: 120 },
      { x: ARENA_WIDTH - 180, y: 170, rx: 190, ry: 120 },
      { x: 180, y: ARENA_HEIGHT - 170, rx: 190, ry: 120 },
      { x: ARENA_WIDTH - 180, y: ARENA_HEIGHT - 170, rx: 190, ry: 120 },
      { x: 260, y: 500, rx: 115, ry: 190 },
      { x: ARENA_WIDTH - 260, y: 500, rx: 115, ry: 190 },
    ];
    for (const z of grassZones) {
      const g = ctx.createRadialGradient(z.x, z.y, 12, z.x, z.y, z.rx);
      g.addColorStop(0, 'rgba(24, 48, 42, 0.45)');
      g.addColorStop(0.65, 'rgba(18, 36, 33, 0.24)');
      g.addColorStop(1, 'rgba(18, 36, 33, 0)');
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.scale(1, z.ry / z.rx);
      ctx.beginPath();
      ctx.arc(0, 0, z.rx, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }

    const dirtZones = [
      { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, rx: 320, ry: 210 },
      { x: 700, y: 180, rx: 220, ry: 85 },
      { x: 700, y: ARENA_HEIGHT - 180, rx: 220, ry: 85 },
    ];
    for (const d of dirtZones) {
      const dg = ctx.createRadialGradient(d.x, d.y, 20, d.x, d.y, d.rx);
      dg.addColorStop(0, 'rgba(48, 41, 38, 0.24)');
      dg.addColorStop(0.65, 'rgba(36, 33, 33, 0.12)');
      dg.addColorStop(1, 'rgba(36, 33, 33, 0)');
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(1, d.ry / d.rx);
      ctx.beginPath();
      ctx.arc(0, 0, d.rx, 0, Math.PI * 2);
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.restore();
    }

    this.paintFloorNoiseAndGrid(
      ctx,
      'rgba(56, 189, 248, 0.06)',
      'rgba(56, 189, 248, 0.16)',
      '#22d3ee',
      'neon'
    );
  }

  private paintLavaFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      100,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.68
    );
    baseGrad.addColorStop(0, '#261816');
    baseGrad.addColorStop(0.58, '#1b1111');
    baseGrad.addColorStop(1, '#100909');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle deep magma heat undertones near corners and center
    const glowSpots = [
      { x: 200, y: 180, r: 190 },
      { x: ARENA_WIDTH - 200, y: ARENA_HEIGHT - 180, r: 190 },
      { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, r: 240 },
      { x: ARENA_WIDTH - 240, y: 200, r: 165 },
      { x: 240, y: ARENA_HEIGHT - 200, r: 165 },
    ];
    for (const s of glowSpots) {
      const g = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, s.r);
      g.addColorStop(0, 'rgba(234, 88, 12, 0.12)');
      g.addColorStop(0.55, 'rgba(154, 52, 18, 0.05)');
      g.addColorStop(1, 'rgba(154, 52, 18, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.paintFloorNoiseAndGrid(
      ctx,
      'rgba(251, 146, 60, 0.065)',
      'rgba(251, 146, 60, 0.18)',
      '#f97316',
      'lava'
    );
  }

  private paintSpaceFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      100,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.68
    );
    baseGrad.addColorStop(0, '#192238');
    baseGrad.addColorStop(0.62, '#10172b');
    baseGrad.addColorStop(1, '#090d1d');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Sleek brushed metallic orbital bulkhead corridors
    ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.fillRect(100, 100, ARENA_WIDTH - 200, 90);
    ctx.fillRect(100, ARENA_HEIGHT - 190, ARENA_WIDTH - 200, 90);
    ctx.fillRect(190, 260, 150, ARENA_HEIGHT - 520);
    ctx.fillRect(ARENA_WIDTH - 340, 260, 150, ARENA_HEIGHT - 520);

    // Cold blue overhead bulkhead reflection bands
    const coldTop = ctx.createLinearGradient(0, 90, 0, 210);
    coldTop.addColorStop(0, 'rgba(96, 165, 250, 0)');
    coldTop.addColorStop(0.5, 'rgba(96, 165, 250, 0.055)');
    coldTop.addColorStop(1, 'rgba(96, 165, 250, 0)');
    ctx.fillStyle = coldTop;
    ctx.fillRect(80, 90, ARENA_WIDTH - 160, 120);
    ctx.fillRect(80, ARENA_HEIGHT - 210, ARENA_WIDTH - 160, 120);

    this.paintFloorNoiseAndGrid(
      ctx,
      'rgba(167, 139, 250, 0.075)',
      'rgba(196, 181, 253, 0.18)',
      '#a78bfa',
      'space'
    );
  }

  private paintCyberFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      80,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.68
    );
    baseGrad.addColorStop(0, '#1e132d');
    baseGrad.addColorStop(0.58, '#140e23');
    baseGrad.addColorStop(1, '#090614');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Recessed circuit walkways and glowing magenta/cyan bus lanes
    ctx.fillStyle = 'rgba(236, 72, 153, 0.045)';
    ctx.fillRect(120, 120, ARENA_WIDTH - 240, 84);
    ctx.fillRect(120, ARENA_HEIGHT - 204, ARENA_WIDTH - 240, 84);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.04)';
    ctx.fillRect(ARENA_WIDTH / 2 - 48, 120, 96, ARENA_HEIGHT - 240);

    // Subtle PCB trace lines baked once
    const rand = mulberry32(6073);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 36; i++) {
      const sx = Math.floor(rand() * (ARENA_WIDTH / 70)) * 70 + 35;
      const sy = Math.floor(rand() * (ARENA_HEIGHT / 70)) * 70 + 35;
      const len = (1 + Math.floor(rand() * 3)) * 70;
      const horiz = rand() > 0.5;
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(236, 72, 153, 0.14)' : 'rgba(34, 211, 238, 0.1)';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      if (horiz) ctx.lineTo(Math.min(ARENA_WIDTH - 35, sx + len), sy);
      else ctx.lineTo(sx, Math.min(ARENA_HEIGHT - 35, sy + len));
      ctx.stroke();

      ctx.fillStyle = i % 3 === 0 ? 'rgba(236, 72, 153, 0.22)' : 'rgba(34, 211, 238, 0.18)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    this.paintFloorNoiseAndGrid(
      ctx,
      'rgba(236, 72, 153, 0.075)',
      'rgba(244, 114, 182, 0.17)',
      '#ec4899',
      'cyber'
    );
  }

  private paintSkyFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      90,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.68
    );
    baseGrad.addColorStop(0, '#162c44');
    baseGrad.addColorStop(0.58, '#0f2034');
    baseGrad.addColorStop(1, '#081221');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // High-altitude cloud-deck skylight bands & brushed steel runway strips
    ctx.fillStyle = 'rgba(186, 230, 253, 0.045)';
    ctx.fillRect(140, 140, ARENA_WIDTH - 280, 110);
    ctx.fillRect(140, ARENA_HEIGHT - 250, ARENA_WIDTH - 280, 110);

    // Soft wind-streaked deck sheen
    const sheen = ctx.createLinearGradient(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    sheen.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.02)');
    sheen.addColorStop(1, 'rgba(14, 165, 233, 0.06)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle chevron launch markings pointing toward center
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
    ctx.lineWidth = 2;
    const midY = ARENA_HEIGHT / 2;
    for (let i = 0; i < 4; i++) {
      const lx = 190 + i * 38;
      ctx.beginPath();
      ctx.moveTo(lx - 12, midY - 22);
      ctx.lineTo(lx, midY);
      ctx.lineTo(lx - 12, midY + 22);
      ctx.stroke();

      const rx = ARENA_WIDTH - 190 - i * 38;
      ctx.beginPath();
      ctx.moveTo(rx + 12, midY - 22);
      ctx.lineTo(rx, midY);
      ctx.lineTo(rx + 12, midY + 22);
      ctx.stroke();
    }

    this.paintFloorNoiseAndGrid(
      ctx,
      'rgba(56, 189, 248, 0.08)',
      'rgba(186, 230, 253, 0.18)',
      '#38bdf8',
      'sky'
    );
  }

  private paintFloorNoiseAndGrid(
    ctx: CanvasRenderingContext2D,
    gridColor: string,
    crossColor: string,
    rimColor: string,
    mapId: MapId = 'neon'
  ): void {
    const seed =
      mapId === 'lava'
        ? 4242
        : mapId === 'space'
          ? 8831
          : mapId === 'cyber'
            ? 6073
            : mapId === 'sky'
              ? 9157
              : 1337;
    const rand = mulberry32(seed);
    const tile = 70;
    const cols = Math.ceil(ARENA_WIDTH / tile);
    const rows = Math.ceil(ARENA_HEIGHT / tile);

    // 1. Beveled metal floor plates with per-tile brightness variance (+-3%) and corner rivets
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = gx * tile;
        const py = gy * tile;
        const variance = (rand() - 0.5) * 0.06; // -0.03 to +0.03
        if (variance > 0) {
          ctx.fillStyle = `rgba(255, 255, 255, ${variance.toFixed(4)})`;
          ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
        } else {
          ctx.fillStyle = `rgba(0, 0, 0, ${(-variance * 1.4).toFixed(4)})`;
          ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
        }

        // Subtle recessed seam shadow
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);

        // Top-left light bevel edge
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.045)';
        ctx.beginPath();
        ctx.moveTo(px + 1.5, py + tile - 2);
        ctx.lineTo(px + 1.5, py + 1.5);
        ctx.lineTo(px + tile - 2, py + 1.5);
        ctx.stroke();

        // Bottom-right dark bevel edge
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
        ctx.beginPath();
        ctx.moveTo(px + tile - 1.5, py + 2);
        ctx.lineTo(px + tile - 1.5, py + tile - 1.5);
        ctx.lineTo(px + 2, py + tile - 1.5);
        ctx.stroke();

        // Tiny corner bolts / rivets
        const rivetOffset = 6;
        ctx.fillStyle = 'rgba(203, 213, 225, 0.08)';
        ctx.fillRect(px + rivetOffset, py + rivetOffset, 2, 2);
        ctx.fillRect(px + tile - rivetOffset - 2, py + rivetOffset, 2, 2);
        ctx.fillRect(px + rivetOffset, py + tile - rivetOffset - 2, 2, 2);
        ctx.fillRect(px + tile - rivetOffset - 2, py + tile - rivetOffset - 2, 2, 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(px + rivetOffset + 1, py + rivetOffset + 1, 1.2, 1.2);
        ctx.fillRect(px + tile - rivetOffset - 1, py + rivetOffset + 1, 1.2, 1.2);
        ctx.fillRect(px + rivetOffset + 1, py + tile - rivetOffset - 1, 1.2, 1.2);
        ctx.fillRect(px + tile - rivetOffset - 1, py + tile - rivetOffset - 1, 1.2, 1.2);
      }
    }

    // Crisp faint theme tint along plate seams
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 0.8;
    for (let x = 0; x <= ARENA_WIDTH; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= ARENA_HEIGHT; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
      ctx.stroke();
    }

    // 2. Map-specific material surface details (baked over plates, below wear & landmarks)
    if (mapId === 'neon') {
      this.paintNeonSurfaceDetails(ctx, rand);
    } else if (mapId === 'lava') {
      this.paintLavaSurfaceDetails(ctx, rand);
    } else {
      this.paintSpaceSurfaceDetails(ctx, rand);
    }

    // 3. Surface grain (thousands of tiny low-alpha speckles for realistic micro-texture)
    for (let i = 0; i < 4200; i++) {
      const sx = rand() * ARENA_WIDTH;
      const sy = rand() * ARENA_HEIGHT;
      const bright = rand() > 0.48;
      const sz = rand() > 0.88 ? 2 : 1;
      const alpha = bright ? 0.015 + rand() * 0.032 : 0.02 + rand() * 0.045;
      if (mapId === 'lava' && bright) {
        ctx.fillStyle = `rgba(180, 145, 130, ${alpha.toFixed(3)})`;
      } else if (mapId === 'space' && bright) {
        ctx.fillStyle = `rgba(186, 206, 245, ${alpha.toFixed(3)})`;
      } else {
        ctx.fillStyle = bright
          ? `rgba(210, 225, 245, ${alpha.toFixed(3)})`
          : `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
      }
      ctx.fillRect(sx, sy, sz, sz);
    }

    // 4. Wear & damage: worn paths, oil/dirt stains, scuffs, scratches
    this.paintFloorWear(ctx, rand, mapId);

    // 5. Industrial floor details: cables/pipes, vents, floor drains, edge hazard stripes
    this.paintFloorDetails(ctx, rand, mapId);

    // Subtle tile junction crosshairs
    ctx.strokeStyle = crossColor;
    ctx.lineWidth = 1.1;
    for (let x = tile; x < ARENA_WIDTH; x += tile * 2) {
      for (let y = tile; y < ARENA_HEIGHT; y += tile * 2) {
        ctx.beginPath();
        ctx.moveTo(x - 4, y);
        ctx.lineTo(x + 4, y);
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x, y + 4);
        ctx.stroke();
      }
    }

    // 6. Emissive light pools on floor around center ring & spawn points
    const cx = ARENA_WIDTH / 2;
    const cy = ARENA_HEIGHT / 2;
    const centerGlow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 310);
    centerGlow.addColorStop(0, `${rimColor}1c`);
    centerGlow.addColorStop(0.55, `${rimColor}09`);
    centerGlow.addColorStop(1, `${rimColor}00`);
    ctx.fillStyle = centerGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, 310, 0, Math.PI * 2);
    ctx.fill();

    // Physically integrated center circle landmark
    ctx.save();
    ctx.translate(cx, cy);
    // Recessed outer ring shadow groove
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `${rimColor}38`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `${rimColor}1c`;
    ctx.lineWidth = 14;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Recessed armored center disc
    const discGrad = ctx.createRadialGradient(-24, -24, 10, 0, 0, 118);
    discGrad.addColorStop(0, 'rgba(30, 41, 59, 0.36)');
    discGrad.addColorStop(0.7, 'rgba(15, 23, 42, 0.48)');
    discGrad.addColorStop(1, 'rgba(2, 6, 23, 0.56)');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = `${rimColor}22`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 114, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Physically integrated spawn rings with soft colored light pools
    for (let i = 0; i < 4 && i < SPAWN_POINTS.length; i++) {
      const sp = SPAWN_POINTS[i];
      const spColor = SPAWN_COLORS[i];
      const spGlow = ctx.createRadialGradient(sp.x, sp.y, 6, sp.x, sp.y, 92);
      spGlow.addColorStop(0, `${spColor}22`);
      spGlow.addColorStop(0.5, `${spColor}0b`);
      spGlow.addColorStop(1, `${spColor}00`);
      ctx.fillStyle = spGlow;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 92, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 39, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `${spColor}3b`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `${spColor}0f`;
      ctx.fill();

      ctx.strokeStyle = `${spColor}44`;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny recessed floor bolts around spawn pad
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
      for (let b = 0; b < 4; b++) {
        const ang = (b * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 43, Math.sin(ang) * 43, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7. Depth: ambient occlusion inward from arena border, corner vignette, diagonal sheen
    this.paintFloorDepth(ctx);

    // Outer metallic arena frame border
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, ARENA_WIDTH - 18, ARENA_HEIGHT - 18);

    // Beveled inner rim shadow on border frame
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, ARENA_WIDTH - 36, ARENA_HEIGHT - 36);

    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(20, 20, ARENA_WIDTH - 40, ARENA_HEIGHT - 40);

    // Perimeter recessed frame lights / ticks
    ctx.fillStyle = `${rimColor}55`;
    for (let x = 30; x < ARENA_WIDTH - 40; x += 60) {
      ctx.fillRect(x, 4, 24, 6);
      ctx.fillRect(x, ARENA_HEIGHT - 10, 24, 6);
    }
    ctx.fillStyle = `${rimColor}38`;
    for (let y = 50; y < ARENA_HEIGHT - 50; y += 60) {
      ctx.fillRect(4, y, 6, 24);
      ctx.fillRect(ARENA_WIDTH - 10, y, 6, 24);
    }
  }

  private paintNeonSurfaceDetails(ctx: CanvasRenderingContext2D, rand: () => number): void {
    const tile = 70;

    // Fine brushed steel horizontal micro-streaks
    ctx.lineWidth = 1;
    for (let i = 0; i < 650; i++) {
      const x = rand() * ARENA_WIDTH;
      const y = rand() * ARENA_HEIGHT;
      const len = 18 + rand() * 85;
      const bright = rand() > 0.45;
      ctx.strokeStyle = bright
        ? `rgba(148, 197, 235, ${(0.012 + rand() * 0.022).toFixed(3)})`
        : `rgba(0, 0, 0, ${(0.03 + rand() * 0.04).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }

    // Thin glowing cyan seams between selected sci-fi steel plates
    const hSeams = [
      { gx1: 1, gx2: 6, gy: 3 },
      { gx1: 14, gx2: 19, gy: 3 },
      { gx1: 1, gx2: 6, gy: 11 },
      { gx1: 14, gx2: 19, gy: 11 },
      { gx1: 7, gx2: 13, gy: 2 },
      { gx1: 7, gx2: 13, gy: 12 },
      { gx1: 5, gx2: 15, gy: 7 },
    ];
    for (const s of hSeams) {
      const y = s.gy * tile;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.gx1 * tile, y);
      ctx.lineTo(s.gx2 * tile, y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const vSeams = [
      { gx: 4, gy1: 3, gy2: 11 },
      { gx: 16, gy1: 3, gy2: 11 },
      { gx: 10, gy1: 1, gy2: 4 },
      { gx: 10, gy1: 10, gy2: 13 },
    ];
    for (const s of vSeams) {
      const x = s.gx * tile;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.075)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, s.gy1 * tile);
      ctx.lineTo(x, s.gy2 * tile);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Wet reflective patches with soft vertical neon light streaks
    const puddles = [
      { x: 470, y: 245, rx: 68, ry: 34, color: '56, 189, 248' },
      { x: ARENA_WIDTH - 490, y: 265, rx: 62, ry: 30, color: '34, 211, 238' },
      { x: 515, y: ARENA_HEIGHT - 245, rx: 74, ry: 32, color: '56, 189, 248' },
      { x: ARENA_WIDTH - 455, y: ARENA_HEIGHT - 270, rx: 56, ry: 28, color: '16, 185, 129' },
      { x: 245, y: 615, rx: 54, ry: 34, color: '56, 189, 248' },
      { x: ARENA_WIDTH - 245, y: 390, rx: 50, ry: 30, color: '245, 158, 11' },
    ];
    for (const p of puddles) {
      ctx.save();
      ctx.beginPath();
      for (let a = 0; a < 14; a++) {
        const ang = (a / 14) * Math.PI * 2;
        const wob = 0.8 + rand() * 0.36;
        const px = p.x + Math.cos(ang) * p.rx * wob;
        const py = p.y + Math.sin(ang) * p.ry * wob;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      // Dark wet sheen darkening underlying steel
      ctx.fillStyle = 'rgba(2, 8, 20, 0.34)';
      ctx.fill();
      ctx.clip();

      // Soft vertical light reflections inside puddle
      for (let s = 0; s < 5; s++) {
        const sx = p.x + (rand() - 0.5) * p.rx * 1.4;
        const sw = 3 + rand() * 9;
        const streak = ctx.createLinearGradient(sx, p.y - p.ry, sx, p.y + p.ry);
        streak.addColorStop(0, `rgba(${p.color}, 0)`);
        streak.addColorStop(0.5, `rgba(${p.color}, ${(0.07 + rand() * 0.08).toFixed(3)})`);
        streak.addColorStop(1, `rgba(${p.color}, 0)`);
        ctx.fillStyle = streak;
        ctx.fillRect(sx - sw / 2, p.y - p.ry, sw, p.ry * 2);
      }

      // Subtle pale rim highlight
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private paintLavaSurfaceDetails(ctx: CanvasRenderingContext2D, rand: () => number): void {
    // Charred dark patches & scorched ash dust
    for (let i = 0; i < 22; i++) {
      const x = 60 + rand() * (ARENA_WIDTH - 120);
      const y = 60 + rand() * (ARENA_HEIGHT - 120);
      const r = 45 + rand() * 110;
      const charred = rand() > 0.38;
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      if (charred) {
        g.addColorStop(0, `rgba(8, 4, 4, ${(0.22 + rand() * 0.16).toFixed(3)})`);
        g.addColorStop(0.65, 'rgba(12, 6, 6, 0.08)');
        g.addColorStop(1, 'rgba(12, 6, 6, 0)');
      } else {
        // Ash dust drift
        g.addColorStop(0, `rgba(115, 98, 90, ${(0.07 + rand() * 0.06).toFixed(3)})`);
        g.addColorStop(0.65, 'rgba(90, 74, 68, 0.03)');
        g.addColorStop(1, 'rgba(90, 74, 68, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Irregular jagged volcanic crack network with dim heat bloom & inner magma glow
    const crackOrigins: Array<{ x: number; y: number; angle: number; steps: number; branch: boolean }> = [
      { x: 60, y: 370, angle: 0.14, steps: 14, branch: true },
      { x: ARENA_WIDTH - 60, y: 350, angle: Math.PI - 0.12, steps: 13, branch: true },
      { x: 560, y: 55, angle: Math.PI * 0.44, steps: 11, branch: true },
      { x: 830, y: ARENA_HEIGHT - 55, angle: -Math.PI * 0.56, steps: 11, branch: true },
      { x: 110, y: 740, angle: -0.35, steps: 10, branch: true },
      { x: ARENA_WIDTH - 120, y: 720, angle: Math.PI + 0.3, steps: 10, branch: true },
      { x: 430, y: 120, angle: 1.05, steps: 8, branch: false },
      { x: ARENA_WIDTH - 420, y: ARENA_HEIGHT - 130, angle: -2.15, steps: 8, branch: false },
    ];

    const emberPts: Array<[number, number]> = [];
    const drawCrackPath = (pts: Array<[number, number]>, widthScale: number): void => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      // Soft wide heat bloom
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.065)';
      ctx.lineWidth = 18 * widthScale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Mid warm glow
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.13)';
      ctx.lineWidth = 7 * widthScale;
      ctx.stroke();

      // Dark fissure groove
      ctx.strokeStyle = 'rgba(18, 6, 4, 0.85)';
      ctx.lineWidth = 3.2 * widthScale;
      ctx.stroke();

      // Dim glowing orange core inside fissure
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.36)';
      ctx.lineWidth = 1.15 * widthScale;
      ctx.stroke();
    };

    for (const c of crackOrigins) {
      const pts: Array<[number, number]> = [[c.x, c.y]];
      let px = c.x;
      let py = c.y;
      let ang = c.angle;
      for (let s = 0; s < c.steps; s++) {
        ang += (rand() - 0.5) * 0.65;
        const len = 24 + rand() * 32;
        px += Math.cos(ang) * len;
        py += Math.sin(ang) * len;
        pts.push([px, py]);
        if (rand() < 0.65) emberPts.push([px, py]);

        if (c.branch && s > 2 && s < c.steps - 2 && rand() < 0.42) {
          const bPts: Array<[number, number]> = [[px, py]];
          let bx = px;
          let by = py;
          let bang = ang + (rand() > 0.5 ? 1 : -1) * (0.45 + rand() * 0.55);
          const bSteps = 3 + Math.floor(rand() * 4);
          for (let bs = 0; bs < bSteps; bs++) {
            bang += (rand() - 0.5) * 0.5;
            const blen = 18 + rand() * 24;
            bx += Math.cos(bang) * blen;
            by += Math.sin(bang) * blen;
            bPts.push([bx, by]);
            if (rand() < 0.5) emberPts.push([bx, by]);
          }
          drawCrackPath(bPts, 0.65);
        }
      }
      drawCrackPath(pts, 1);
    }

    // Small glowing ember specks resting near fissures & ash flakes
    for (const [ex, ey] of emberPts) {
      const count = 2 + Math.floor(rand() * 4);
      for (let i = 0; i < count; i++) {
        const ox = ex + (rand() - 0.5) * 58;
        const oy = ey + (rand() - 0.5) * 58;
        const sz = rand() > 0.7 ? 2 : 1.3;
        ctx.fillStyle =
          rand() > 0.4
            ? `rgba(251, 146, 60, ${(0.18 + rand() * 0.25).toFixed(3)})`
            : `rgba(253, 186, 116, ${(0.14 + rand() * 0.2).toFixed(3)})`;
        ctx.fillRect(ox, oy, sz, sz);
      }
    }
  }

  private paintSpaceSurfaceDetails(ctx: CanvasRenderingContext2D, rand: () => number): void {
    // Faint brushed metal cold blue streaks
    ctx.lineWidth = 1;
    for (let i = 0; i < 420; i++) {
      const x = rand() * ARENA_WIDTH;
      const y = rand() * ARENA_HEIGHT;
      const len = 24 + rand() * 90;
      ctx.strokeStyle = `rgba(147, 197, 253, ${(0.012 + rand() * 0.024).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }

    // Subtle hexagonal/panel holo-line inlays around central orbital zone
    ctx.save();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.065)';
    ctx.lineWidth = 1;
    const hexR = 34;
    const hexH = Math.sqrt(3) * hexR;
    const cx = ARENA_WIDTH / 2;
    const cy = ARENA_HEIGHT / 2;
    for (let gx = 100; gx < ARENA_WIDTH - 100; gx += hexR * 1.5) {
      const colIdx = Math.round(gx / (hexR * 1.5));
      for (let gy = 80; gy < ARENA_HEIGHT - 80; gy += hexH) {
        const py = gy + (colIdx % 2 === 0 ? 0 : hexH / 2);
        const dist = Math.hypot(gx - cx, py - cy);
        // Only draw hex mesh in subtle orbital bands so deck stays crisp
        if (dist > 340 && dist < 560 && rand() > 0.35) {
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3;
            const hx = gx + Math.cos(ang) * (hexR - 2);
            const hy = py + Math.sin(ang) * (hexR - 2);
            if (k === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // Recessed glass inspection windows showing deep space star-dust inlays
    const windows = [
      { x: 455, y: 120, w: 120, h: 48 },
      { x: ARENA_WIDTH - 575, y: 120, w: 120, h: 48 },
      { x: 455, y: ARENA_HEIGHT - 168, w: 120, h: 48 },
      { x: ARENA_WIDTH - 575, y: ARENA_HEIGHT - 168, w: 120, h: 48 },
    ];
    for (const win of windows) {
      ctx.save();
      // Metallic frame lip
      ctx.fillStyle = 'rgba(30, 41, 59, 0.8)';
      drawRoundedRectPath(ctx, win.x - 4, win.y - 4, win.w + 8, win.h + 8, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Deep space void interior
      drawRoundedRectPath(ctx, win.x, win.y, win.w, win.h, 3);
      const voidGrad = ctx.createLinearGradient(win.x, win.y, win.x + win.w, win.y + win.h);
      voidGrad.addColorStop(0, '#040614');
      voidGrad.addColorStop(0.5, '#090e26');
      voidGrad.addColorStop(1, '#030510');
      ctx.fillStyle = voidGrad;
      ctx.fill();
      ctx.clip();

      // Subtle purple nebula mist
      const neb = ctx.createRadialGradient(
        win.x + win.w * (0.3 + rand() * 0.4),
        win.y + win.h * 0.5,
        2,
        win.x + win.w * 0.5,
        win.y + win.h * 0.5,
        win.w * 0.6
      );
      neb.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
      neb.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = neb;
      ctx.fillRect(win.x, win.y, win.w, win.h);

      // Tiny stars
      for (let s = 0; s < 16; s++) {
        const sx = win.x + 4 + rand() * (win.w - 8);
        const sy = win.y + 4 + rand() * (win.h - 8);
        ctx.fillStyle =
          rand() > 0.4 ? 'rgba(226, 232, 240, 0.65)' : 'rgba(196, 181, 253, 0.55)';
        ctx.fillRect(sx, sy, rand() > 0.85 ? 2 : 1, rand() > 0.85 ? 2 : 1);
      }

      // Crossbar mullion
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(win.x + win.w / 2, win.y);
      ctx.lineTo(win.x + win.w / 2, win.y + win.h);
      ctx.stroke();

      // Faint diagonal glass specular reflection
      ctx.fillStyle = 'rgba(186, 230, 253, 0.065)';
      ctx.beginPath();
      ctx.moveTo(win.x + 8, win.y);
      ctx.lineTo(win.x + 28, win.y);
      ctx.lineTo(win.x + 6, win.y + win.h);
      ctx.lineTo(win.x - 14, win.y + win.h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Perimeter star-dust rim dots
    for (let i = 0; i < 150; i++) {
      const sx = rand() * ARENA_WIDTH;
      const sy = rand() * ARENA_HEIGHT;
      if (sx > 120 && sx < ARENA_WIDTH - 120 && sy > 120 && sy < ARENA_HEIGHT - 120) continue;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(226, 232, 240, 0.34)' : 'rgba(167, 139, 250, 0.34)';
      ctx.fillRect(sx, sy, 1.8, 1.8);
    }
  }

  private paintFloorWear(ctx: CanvasRenderingContext2D, rand: () => number, mapId: MapId): void {
    const cx = ARENA_WIDTH / 2;
    const cy = ARENA_HEIGHT / 2;

    // Subtle worn walking paths radiating from spawn points toward the center
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < Math.min(4, SPAWN_POINTS.length); i++) {
      const sp = SPAWN_POINTS[i];
      const mx = (sp.x + cx) / 2 + (rand() - 0.5) * 90;
      const my = (sp.y + cy) / 2 + (rand() - 0.5) * 70;
      ctx.strokeStyle =
        mapId === 'lava' ? 'rgba(160, 128, 110, 0.032)' : 'rgba(203, 213, 225, 0.028)';
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.quadraticCurveTo(mx, my, cx, cy);
      ctx.stroke();

      ctx.strokeStyle =
        mapId === 'lava' ? 'rgba(180, 145, 125, 0.022)' : 'rgba(226, 232, 240, 0.02)';
      ctx.lineWidth = 22;
      ctx.stroke();
    }
    ctx.restore();

    // Oil / dirt / soot stains (soft radial blobs)
    for (let i = 0; i < 20; i++) {
      const x = 50 + rand() * (ARENA_WIDTH - 100);
      const y = 50 + rand() * (ARENA_HEIGHT - 100);
      const r = 22 + rand() * 54;
      const stain = ctx.createRadialGradient(x, y, 2, x, y, r);
      const alpha = 0.09 + rand() * 0.14;
      stain.addColorStop(0, `rgba(4, 6, 10, ${alpha.toFixed(3)})`);
      stain.addColorStop(0.55, `rgba(10, 10, 12, ${(alpha * 0.45).toFixed(3)})`);
      stain.addColorStop(1, 'rgba(10, 10, 12, 0)');
      ctx.fillStyle = stain;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scuff marks (short curved worn rubber/boot smears)
    ctx.lineCap = 'round';
    for (let i = 0; i < 95; i++) {
      const x = 40 + rand() * (ARENA_WIDTH - 80);
      const y = 40 + rand() * (ARENA_HEIGHT - 80);
      const ang = rand() * Math.PI * 2;
      const len = 8 + rand() * 18;
      ctx.strokeStyle = `rgba(0, 0, 0, ${(0.08 + rand() * 0.1).toFixed(3)})`;
      ctx.lineWidth = 1.6 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }

    // Faint metallic scratches
    for (let i = 0; i < 160; i++) {
      const x = 35 + rand() * (ARENA_WIDTH - 70);
      const y = 35 + rand() * (ARENA_HEIGHT - 70);
      const ang = rand() * Math.PI * 2;
      const len = 6 + rand() * 28;
      ctx.strokeStyle =
        rand() > 0.35
          ? `rgba(226, 232, 240, ${(0.025 + rand() * 0.045).toFixed(3)})`
          : `rgba(0, 0, 0, ${(0.12 + rand() * 0.12).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  private paintFloorDetails(ctx: CanvasRenderingContext2D, rand: () => number, mapId: MapId): void {
    const tile = 70;

    // Subtle yellow/black hazard-stripe strips near arena edges (low alpha)
    const hazardStrips = [
      { x: 320, y: 26, w: 120, h: 12 },
      { x: ARENA_WIDTH - 440, y: 26, w: 120, h: 12 },
      { x: 320, y: ARENA_HEIGHT - 38, w: 120, h: 12 },
      { x: ARENA_WIDTH - 440, y: ARENA_HEIGHT - 38, w: 120, h: 12 },
      { x: 26, y: 290, w: 12, h: 100 },
      { x: ARENA_WIDTH - 38, y: 290, w: 12, h: 100 },
      { x: 26, y: ARENA_HEIGHT - 390, w: 12, h: 100 },
      { x: ARENA_WIDTH - 38, y: ARENA_HEIGHT - 390, w: 12, h: 100 },
    ];
    for (const hs of hazardStrips) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(hs.x, hs.y, hs.w, hs.h);
      ctx.clip();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(hs.x, hs.y, hs.w, hs.h);
      ctx.fillStyle =
        mapId === 'lava' ? 'rgba(245, 158, 11, 0.16)' : 'rgba(250, 204, 21, 0.14)';
      const span = Math.max(hs.w, hs.h) + 24;
      for (let d = -20; d < span; d += 14) {
        ctx.beginPath();
        ctx.moveTo(hs.x + d, hs.y - 2);
        ctx.lineTo(hs.x + d + 6, hs.y - 2);
        ctx.lineTo(hs.x + d - 8, hs.y + hs.h + 2);
        ctx.lineTo(hs.x + d - 14, hs.y + hs.h + 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
      ctx.lineWidth = 1;
      ctx.strokeRect(hs.x, hs.y, hs.w, hs.h);
    }

    // Thin cables / pipes tucked neatly along selected tile seams
    const pipes = [
      { x1: 2 * tile, y1: 5 * tile, x2: 5 * tile, y2: 5 * tile },
      { x1: 15 * tile, y1: 9 * tile, x2: 18 * tile, y2: 9 * tile },
      { x1: 8 * tile, y1: 1 * tile, x2: 8 * tile, y2: 4 * tile },
      { x1: 12 * tile, y1: 10 * tile, x2: 12 * tile, y2: 13 * tile },
    ];
    for (const p of pipes) {
      const horiz = p.y1 === p.y2;
      // Outer channel shadow
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y1);
      ctx.lineTo(p.x2, p.y2);
      ctx.stroke();
      // Metallic pipe body
      ctx.strokeStyle =
        mapId === 'lava' ? 'rgba(92, 68, 60, 0.6)' : 'rgba(71, 85, 105, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // Tiny highlight along pipe
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.12)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(p.x1 + (horiz ? 0 : -0.7), p.y1 + (horiz ? -0.7 : 0));
      ctx.lineTo(p.x2 + (horiz ? 0 : -0.7), p.y2 + (horiz ? -0.7 : 0));
      ctx.stroke();

      // Clamps every 35px
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      const len = horiz ? Math.abs(p.x2 - p.x1) : Math.abs(p.y2 - p.y1);
      for (let d = 18; d < len; d += 35) {
        if (horiz) ctx.fillRect(p.x1 + d - 2, p.y1 - 3, 4, 6);
        else ctx.fillRect(p.x1 - 3, p.y1 + d - 2, 6, 4);
      }
    }

    // Recessed floor vent grates
    const vents = [
      { x: 160, y: 390, w: 52, h: 32 },
      { x: ARENA_WIDTH - 212, y: 580, w: 52, h: 32 },
      { x: 840, y: 205, w: 48, h: 30 },
      { x: 510, y: ARENA_HEIGHT - 235, w: 48, h: 30 },
      { x: 1050, y: 370, w: 40, h: 48 },
      { x: 310, y: 615, w: 40, h: 48 },
    ];
    for (const v of vents) {
      ctx.fillStyle = 'rgba(2, 6, 12, 0.56)';
      ctx.fillRect(v.x, v.y, v.w, v.h);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(v.x, v.y, v.w, v.h);

      // Slotted louvers
      ctx.fillStyle = 'rgba(51, 65, 85, 0.42)';
      if (v.w >= v.h) {
        for (let sy = v.y + 4; sy < v.y + v.h - 3; sy += 5) {
          ctx.fillRect(v.x + 4, sy, v.w - 8, 2.2);
        }
      } else {
        for (let sx = v.x + 4; sx < v.x + v.w - 3; sx += 5) {
          ctx.fillRect(sx, v.y + 4, 2.2, v.h - 8);
        }
      }
    }

    // Circular floor drains with subtle dark grime ring
    const drains = [
      { x: 495 + (rand() - 0.5) * 10, y: 500 },
      { x: ARENA_WIDTH - 495 + (rand() - 0.5) * 10, y: 500 },
      { x: 700, y: 245 },
      { x: 700, y: ARENA_HEIGHT - 245 },
    ];
    for (const dr of drains) {
      const grime = ctx.createRadialGradient(dr.x, dr.y, 4, dr.x, dr.y, 26);
      grime.addColorStop(0, 'rgba(0, 0, 0, 0.36)');
      grime.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grime;
      ctx.beginPath();
      ctx.arc(dr.x, dr.y, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(2, 6, 12, 0.72)';
      ctx.beginPath();
      ctx.arc(dr.x, dr.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(71, 85, 105, 0.48)';
      ctx.lineWidth = 1.2;
      for (let g = -6; g <= 6; g += 4) {
        ctx.beginPath();
        ctx.moveTo(dr.x - 8, dr.y + g);
        ctx.lineTo(dr.x + 8, dr.y + g);
        ctx.stroke();
      }
    }
  }

  private paintFloorDepth(ctx: CanvasRenderingContext2D): void {
    // Ambient occlusion shadow where floor meets outer border (all 4 edges)
    const aoDepth = 58;
    const topAO = ctx.createLinearGradient(0, 18, 0, 18 + aoDepth);
    topAO.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    topAO.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(18, 18, ARENA_WIDTH - 36, aoDepth);

    const botAO = ctx.createLinearGradient(0, ARENA_HEIGHT - 18, 0, ARENA_HEIGHT - 18 - aoDepth);
    botAO.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    botAO.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = botAO;
    ctx.fillRect(18, ARENA_HEIGHT - 18 - aoDepth, ARENA_WIDTH - 36, aoDepth);

    const leftAO = ctx.createLinearGradient(18, 0, 18 + aoDepth, 0);
    leftAO.addColorStop(0, 'rgba(0, 0, 0, 0.46)');
    leftAO.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftAO;
    ctx.fillRect(18, 18, aoDepth, ARENA_HEIGHT - 36);

    const rightAO = ctx.createLinearGradient(ARENA_WIDTH - 18, 0, ARENA_WIDTH - 18 - aoDepth, 0);
    rightAO.addColorStop(0, 'rgba(0, 0, 0, 0.46)');
    rightAO.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rightAO;
    ctx.fillRect(ARENA_WIDTH - 18 - aoDepth, 18, aoDepth, ARENA_HEIGHT - 36);

    // Soft radial vignette darkening corners
    const vig = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_HEIGHT * 0.34,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.62
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.7, 'rgba(0, 0, 0, 0.14)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Faint diagonal top-down light sheen across arena
    const sheen = ctx.createLinearGradient(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    sheen.addColorStop(0, 'rgba(226, 238, 255, 0.055)');
    sheen.addColorStop(0.35, 'rgba(226, 238, 255, 0.012)');
    sheen.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  }


  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState): void {
    const q = state.quality;
    const isLow = q === 'low';
    const useBlur = q === 'high';

    ctx.fillStyle =
      state.mapId === 'lava'
        ? '#0e0707'
        : state.mapId === 'space'
          ? '#070a18'
          : state.mapId === 'cyber'
            ? '#07050f'
            : state.mapId === 'sky'
              ? '#070f1d'
              : '#050a14';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2 + state.shakeX, height / 2 + state.shakeY);
    ctx.scale(state.zoom, state.zoom);
    ctx.translate(-state.cameraX, -state.cameraY);

    const floor = this.getFloorCache(state.mapId);
    if (floor) ctx.drawImage(floor, 0, 0);

    // Resolve local player and auto-aim target in a single zero-allocation pass
    let localPlayer: PlayerState | null = null;
    let autoAimTarget: PlayerState | null = null;
    const players = state.players;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.id === state.localId) localPlayer = p;
      if (state.autoAimTargetId && p.id === state.autoAimTargetId && p.alive) autoAimTarget = p;
    }

    // King of the Hill glowing control zone
    if (state.kothZone) {
      this.drawKothZone(ctx, state.kothZone, state.time, useBlur);
    }

    // Map-specific hazards: Lava Pools, Boost/Jump Pads, Cyber Teleporters
    for (let i = 0; i < state.lavaPools.length; i++) {
      this.drawLavaPool(ctx, state.lavaPools[i], state.time, useBlur, isLow);
    }
    for (let i = 0; i < state.boostPads.length; i++) {
      this.drawBoostPad(ctx, state.boostPads[i], state.time, isLow);
    }
    for (let i = 0; i < state.teleporters.length; i++) {
      this.drawTeleporter(ctx, state.teleporters[i], state.time, useBlur);
    }

    for (let i = 0; i < HEALTH_PODS.length; i++) {
      this.drawHealthPod(ctx, HEALTH_PODS[i], state.time, q);
    }

    // Shield Domes & Heal Fields
    for (let i = 0; i < state.domes.length; i++) {
      this.drawShieldDome(ctx, state.domes[i], state.time, useBlur);
    }

    // Supply Drop Beacons
    for (let i = 0; i < state.supplyDrops.length; i++) {
      this.drawSupplyDropTelegraph(ctx, state.supplyDrops[i], state.time, useBlur);
    }

    // Meteor Strike Warning Circles
    for (let i = 0; i < state.meteors.length; i++) {
      this.drawMeteorTelegraph(ctx, state.meteors[i], useBlur);
    }

    for (let i = 0; i < state.pickups.length; i++) {
      const pk = state.pickups[i];
      if (pk.active) this.drawPickup(ctx, pk, state.time, isLow);
    }

    // Crate drop shadows (metal wall drop shadows are pre-baked onto the floor cache)
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    for (let i = 0; i < state.crates.length; i++) {
      const crate = state.crates[i];
      if (crate.hp > 0) {
        const hs = crate.size / 2;
        ctx.fillRect(crate.x - hs + 6, crate.y - hs + 8, crate.size, crate.size);
      }
    }

    if (autoAimTarget) {
      this.drawAutoAimReticle(ctx, autoAimTarget.x, autoAimTarget.y, state.time);
    }

    const overdriveActive = state.activeChaos?.type === 'OVERDRIVE';
    const cloakStorm = state.activeChaos?.type === 'INVISIBLE';
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.alive) {
        this.drawPlayer(
          ctx,
          p,
          p.id === state.localId,
          state.time,
          overdriveActive,
          cloakStorm,
          state.matchMode,
          q
        );
      }
    }

    for (let i = 0; i < state.crates.length; i++) {
      const crate = state.crates[i];
      if (crate.hp > 0) this.drawSupplyCrate(ctx, crate, state.time, isLow);
    }

    // Pre-rendered static metal walls in one drawImage call
    const wallCache = this.getMetalWallCache(state.mapId);
    if (wallCache) ctx.drawImage(wallCache, 0, 0);

    // Moving cyber walls
    for (let i = 0; i < state.movingWalls.length; i++) {
      this.drawMovingWall(ctx, state.movingWalls[i], state.time, useBlur);
    }

    // Only energy walls animate per-frame
    for (let i = 0; i < ARENA_WALLS.length; i++) {
      const wall = ARENA_WALLS[i];
      if (wall.kind === 'energy') this.drawEnergyWall(ctx, wall, state.time, state.mapId, useBlur);
    }

    for (let i = 0; i < state.beams.length; i++) {
      this.drawBeam(ctx, state.beams[i], useBlur);
    }
    for (let i = 0; i < state.grenades.length; i++) {
      this.drawGrenade(ctx, state.grenades[i], state.time, useBlur);
    }
    for (let i = 0; i < state.projectiles.length; i++) {
      this.drawProjectile(ctx, state.projectiles[i], q);
    }
    for (let i = 0; i < state.particles.length; i++) {
      this.drawParticle(ctx, state.particles[i], useBlur);
    }

    if (state.zone.active) {
      this.drawDangerZone(ctx, state.zone, state.time, q);
    }

    // Directional Damage Arcs around Local Player
    if (localPlayer && localPlayer.alive) {
      for (let i = 0; i < state.dirDamage.length; i++) {
        this.drawDirectionalDamage(ctx, localPlayer.x, localPlayer.y, state.dirDamage[i]);
      }
    }

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.alive && p.activeEmote && p.activeEmote.timer > 0) {
        this.drawEmoteBubble(ctx, p, state.time, useBlur);
      }
    }

    for (let i = 0; i < state.floatingTexts.length; i++) {
      this.drawFloatingText(ctx, state.floatingTexts[i], isLow);
    }

    ctx.restore();

    if (state.replaying) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, width - 8, height - 8);
      ctx.restore();
    }

    // Screen-center subtle Hit-Marker flash
    if (state.hitMarkerTimer > 0) {
      this.drawHitMarker(ctx, width / 2, height / 2, state.hitMarkerTimer, state.hitMarkerKill);
    }

    if (state.damageFlash > 0.01) {
      if (isLow) {
        const a = Math.min(0.28, state.damageFlash * 0.28);
        ctx.strokeStyle = `rgba(244, 63, 94, ${a})`;
        ctx.lineWidth = 28;
        ctx.strokeRect(0, 0, width, height);
      } else {
        const grad = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.25,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.72
        );
        grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
        grad.addColorStop(1, `rgba(244, 63, 94, ${Math.min(0.45, state.damageFlash * 0.45)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }
    }

    if (state.outsideZone) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * 9);
      if (isLow) {
        ctx.strokeStyle = `rgba(220, 38, 38, ${0.32 + pulse * 0.2})`;
        ctx.lineWidth = 24;
        ctx.strokeRect(0, 0, width, height);
      } else {
        const zg = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.22,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.72
        );
        zg.addColorStop(0, 'rgba(220, 38, 38, 0)');
        zg.addColorStop(1, `rgba(220, 38, 38, ${0.28 + pulse * 0.22})`);
        ctx.fillStyle = zg;
        ctx.fillRect(0, 0, width, height);
      }
    }

    this.drawCircularRadar(ctx, width, height, state, localPlayer, isLow);
  }

  private drawLavaPool(
    ctx: CanvasRenderingContext2D,
    pool: LavaPool,
    time: number,
    useBlur: boolean,
    isLow: boolean
  ): void {
    if (pool.phase === 'idle') {
      ctx.fillStyle = 'rgba(24, 15, 14, 0.75)';
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pool.x, pool.y, pool.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    ctx.save();
    ctx.translate(pool.x, pool.y);
    if (pool.phase === 'warning') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 16);
      ctx.fillStyle = `rgba(249, 115, 22, ${0.14 + pulse * 0.16})`;
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 3;
      if (!isLow) ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, pool.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!isLow) ctx.setLineDash([]);
    } else {
      if (isLow) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(0, 0, pool.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(0, 0, pool.radius * 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, pool.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, pool.radius);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.45, '#f97316');
        grad.addColorStop(0.85, '#dc2626');
        grad.addColorStop(1, 'rgba(153, 27, 27, 0.25)');
        if (useBlur) {
          ctx.shadowColor = '#f97316';
          ctx.shadowBlur = 14;
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, pool.radius, 0, Math.PI * 2);
        ctx.fill();
        if (useBlur) ctx.shadowBlur = 0;

        for (let i = 0; i < 4; i++) {
          const a = time * 1.1 + i * 1.57;
          const r = pool.radius * (0.25 + 0.35 * ((Math.sin(time * 3 + i) + 1) / 2));
          ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 4 + Math.sin(time * 7 + i * 2) * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawBoostPad(ctx: CanvasRenderingContext2D, pad: BoostPad, time: number, isLow: boolean): void {
    const angle = Math.atan2(pad.dirY, pad.dirX);
    const cx = pad.x + pad.w / 2;
    const cy = pad.y + pad.h / 2;
    const len = Math.max(pad.w, pad.h);
    const thick = Math.min(pad.w, pad.h);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.fillStyle = pad.isJump ? 'rgba(14, 116, 144, 0.45)' : 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = pad.isJump ? '#38bdf8' : '#a78bfa';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-len / 2, -thick / 2, len, thick, 8);
    ctx.fill();
    ctx.stroke();

    if (!isLow) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-len / 2 + 4, -thick / 2 + 4, len - 8, thick - 8, 5);
      ctx.clip();
    }

    const offset = isLow ? 14 : (time * 65) % 28;
    ctx.strokeStyle = pad.isJump ? '#fde047' : '#67e8f9';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let x = -len / 2 + offset; x < len / 2 - 4; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x - 7, -thick * 0.28);
      ctx.lineTo(x + 7, 0);
      ctx.lineTo(x - 7, thick * 0.28);
      ctx.stroke();
    }

    if (!isLow) ctx.restore();
    ctx.restore();
  }

  private drawKothZone(
    ctx: CanvasRenderingContext2D,
    kz: KothZoneState,
    time: number,
    useBlur: boolean
  ): void {
    const color = kz.contested
      ? '#fb923c'
      : kz.ownerTeam === 0
        ? '#22d3ee'
        : kz.ownerTeam === 1
          ? '#fb7185'
          : '#facc15';
    ctx.save();
    ctx.translate(kz.x, kz.y);
    const pulse = 1 + Math.sin(time * 4) * 0.035;
    ctx.fillStyle = `${color}22`;
    ctx.beginPath();
    ctx.arc(0, 0, kz.radius * pulse, 0, Math.PI * 2);
    ctx.fill();

    if (useBlur) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, kz.radius, time * 0.45, time * 0.45 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.shadowBlur = 0;
    ctx.fillStyle = `${color}cc`;
    ctx.font = '700 13px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kz.contested ? 'CONTESTED' : 'HILL ZONE', 0, -kz.radius + 20);
    ctx.restore();
  }

  private drawTeleporter(
    ctx: CanvasRenderingContext2D,
    tp: TeleporterPad,
    time: number,
    useBlur: boolean
  ): void {
    ctx.save();
    ctx.translate(tp.x, tp.y);
    if (useBlur) {
      ctx.shadowColor = tp.color;
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = `${tp.color}28`;
    ctx.beginPath();
    ctx.arc(0, 0, tp.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = tp.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, tp.radius, time * 2.5, time * 2.5 + Math.PI * 1.45);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, tp.radius * 0.56, -time * 3.2, -time * 3.2 + Math.PI * 1.2);
    ctx.stroke();
    ctx.restore();
  }

  private drawMovingWall(
    ctx: CanvasRenderingContext2D,
    mw: MovingWallState,
    time: number,
    useBlur: boolean
  ): void {
    ctx.save();
    if (useBlur) {
      ctx.shadowColor = mw.color;
      ctx.shadowBlur = 12;
    }
    ctx.fillStyle = '#1e1b33';
    ctx.strokeStyle = mw.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(mw.x, mw.y, mw.w, mw.h, 5);
    ctx.fill();
    ctx.stroke();

    const pulse = 0.55 + Math.sin(time * 5) * 0.3;
    ctx.fillStyle = mw.color;
    ctx.globalAlpha = pulse;
    ctx.fillRect(mw.x + 8, mw.y + mw.h / 2 - 2, mw.w - 16, 4);
    ctx.restore();
  }

  private drawShieldDome(
    ctx: CanvasRenderingContext2D,
    d: ShieldDome,
    time: number,
    useBlur: boolean
  ): void {
    ctx.save();
    ctx.translate(d.x, d.y);
    const fade = Math.min(1, d.life / 0.8);
    ctx.globalAlpha = fade;
    if (d.isHealField) {
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, time * 0.9, time * 0.9 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = `${d.color}1e`;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      if (useBlur) {
        ctx.shadowColor = d.color;
        ctx.shadowBlur = 12;
      }
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSupplyDropTelegraph(
    ctx: CanvasRenderingContext2D,
    sd: SupplyDropTelegraph,
    time: number,
    useBlur: boolean
  ): void {
    const prog = 1 - sd.timer / sd.maxTimer;
    ctx.save();
    ctx.translate(sd.x, sd.y);

    ctx.fillStyle = `rgba(251, 191, 36, ${0.12 + prog * 0.2})`;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 52 * (1 - prog * 0.72), 0, Math.PI * 2);
    ctx.stroke();

    const yOff = (1 - prog) * -190;
    ctx.fillStyle = '#f59e0b';
    if (useBlur) {
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 12;
    }
    ctx.fillRect(-14, yOff - 14, 28, 28);
    if (useBlur) ctx.shadowBlur = 0;

    ctx.font = '700 11px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(Math.sin(time * 12) > 0 ? 'SUPPLY DROP' : 'INCOMING', 0, -60);

    ctx.restore();
  }

  private drawMeteorTelegraph(ctx: CanvasRenderingContext2D, mt: MeteorTelegraph, useBlur: boolean): void {
    const prog = 1 - mt.timer / mt.maxTimer;
    ctx.save();
    ctx.translate(mt.x, mt.y);

    ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + prog * 0.26})`;
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, mt.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, mt.radius * prog, 0, Math.PI * 2);
    ctx.fill();

    const yOff = (1 - prog) * -220;
    ctx.fillStyle = '#fef08a';
    if (useBlur) {
      ctx.shadowColor = '#ea580c';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.arc(0, yOff, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawDirectionalDamage(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    dd: DirectionalDamage
  ): void {
    const alpha = Math.max(0, dd.timer / dd.maxTimer);
    ctx.save();
    ctx.translate(px, py);
    ctx.strokeStyle = `rgba(251, 113, 133, ${alpha * 0.92})`;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 48, dd.angle - 0.38, dd.angle + 0.38);
    ctx.stroke();
    ctx.restore();
  }

  private drawHitMarker(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    timer: number,
    isKill: boolean
  ): void {
    const alpha = Math.min(1, timer * 6);
    const size = isKill ? 15 : 10;
    const gap = isKill ? 6 : 5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = isKill ? '#fb7185' : '#ffffff';
    ctx.lineWidth = isKill ? 3 : 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < HIT_MARKER_DIRS.length; i++) {
      const dx = HIT_MARKER_DIRS[i][0];
      const dy = HIT_MARKER_DIRS[i][1];
      ctx.beginPath();
      ctx.moveTo(dx * gap, dy * gap);
      ctx.lineTo(dx * size, dy * size);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDangerZone(
    ctx: CanvasRenderingContext2D,
    zone: DangerZoneState,
    time: number,
    quality: GraphicsQuality
  ): void {
    const pad = 1200;
    const isLow = quality === 'low';
    const useBlur = quality === 'high';
    const r = Math.max(10, zone.radius);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-pad, -pad, ARENA_WIDTH + pad * 2, ARENA_HEIGHT + pad * 2);
    ctx.arc(zone.centerX, zone.centerY, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
    ctx.fill('evenodd');

    const pulse = 0.75 + 0.25 * Math.sin(time * 7);
    ctx.strokeStyle = `rgba(251, 113, 133, ${0.55 * pulse})`;
    ctx.lineWidth = isLow ? 6 : 10;
    if (useBlur) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.arc(zone.centerX, zone.centerY, r, 0, Math.PI * 2);
    ctx.stroke();
    if (useBlur) ctx.shadowBlur = 0;

    if (!isLow) {
      ctx.strokeStyle = '#ffe4e6';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([22, 14]);
      ctx.lineDashOffset = -time * 55;
      ctx.beginPath();
      ctx.arc(zone.centerX, zone.centerY, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (zone.radius > zone.minRadius + 12) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.6;
      if (!isLow) ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(zone.centerX, zone.centerY, zone.minRadius, 0, Math.PI * 2);
      ctx.stroke();
      if (!isLow) ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawHealthPod(
    ctx: CanvasRenderingContext2D,
    pod: HealthPod,
    time: number,
    quality: GraphicsQuality
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    const isLow = quality === 'low';
    ctx.save();
    ctx.translate(pod.x, pod.y);

    if (!isLow) {
      const sprite = this.getGlowSprite('#10b981');
      if (sprite) {
        const gs = (pod.radius + 16) * 2;
        ctx.globalAlpha = 0.45 + pulse * 0.2;
        ctx.drawImage(sprite, -gs / 2, -gs / 2, gs, gs);
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, pod.radius - 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const scale = 0.95 + pulse * 0.08;
    ctx.scale(scale, scale);
    ctx.fillStyle = '#6ee7b7';
    if (quality === 'high') {
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 10;
    }
    ctx.fillRect(-5, -15, 10, 30);
    ctx.fillRect(-15, -5, 30, 10);

    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: Pickup, time: number, isLow: boolean): void {
    const bob = isLow ? 0 : Math.sin(time * 4 + pk.bobPhase) * 3.5;
    const isHeavy = pk.type.startsWith('weapon_');
    const color =
      pk.type === 'health'
        ? '#34d399'
        : pk.type === 'shield'
        ? '#38bdf8'
        : pk.type === 'weapon_rocket'
        ? '#fb923c'
        : pk.type === 'weapon_railgun'
        ? '#67e8f9'
        : pk.type === 'weapon_flamethrower'
        ? '#f97316'
        : pk.type === 'weapon_lightning'
        ? '#a5f3fc'
        : '#fbbf24';
    const bg =
      pk.type === 'health'
        ? '#064e3b'
        : pk.type === 'shield'
        ? '#0c4a6e'
        : pk.type === 'weapon_rocket'
        ? '#431407'
        : pk.type === 'weapon_railgun'
        ? '#083344'
        : pk.type === 'weapon_flamethrower'
        ? '#451208'
        : pk.type === 'weapon_lightning'
        ? '#102a43'
        : '#451a03';

    ctx.save();
    ctx.translate(pk.x, pk.y + bob);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 19 - bob, isHeavy ? 18 : 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!isLow) {
      const sprite = this.getGlowSprite(color);
      if (sprite) {
        const gs = isHeavy ? 68 : 52;
        ctx.drawImage(sprite, -gs / 2, -gs / 2, gs, gs);
      }
    }

    if (isHeavy) {
      ctx.save();
      ctx.rotate(-time * 1.4);
      ctx.strokeStyle = `${color}aa`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = bg;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    if (pk.type === 'shield') {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(a) * 15;
        const py = Math.sin(a) * 15;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (isHeavy) {
      ctx.roundRect(-20, -14, 40, 28, 7);
    } else {
      ctx.roundRect(-14, -14, 28, 28, 7);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    if (pk.type === 'health') {
      ctx.fillRect(-3.2, -8.5, 6.4, 17);
      ctx.fillRect(-8.5, -3.2, 17, 6.4);
    } else if (pk.type === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, -4);
      ctx.lineTo(6, 3.5);
      ctx.lineTo(0, 8.5);
      ctx.lineTo(-6, 3.5);
      ctx.lineTo(-7, -4);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    } else if (pk.type === 'weapon_rocket') {
      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(-11, -3.5, 18, 7);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(7, -5);
      ctx.lineTo(14, 0);
      ctx.lineTo(7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-13, -6, 3, 12);
    } else if (pk.type === 'weapon_railgun') {
      ctx.fillStyle = '#cffafe';
      ctx.fillRect(-13, -4, 26, 2.8);
      ctx.fillRect(-13, 1.2, 26, 2.8);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-6, -1.5, 16, 3);
    } else if (pk.type === 'weapon_flamethrower') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.quadraticCurveTo(8, -1, 5, 7);
      ctx.quadraticCurveTo(0, 10, -5, 7);
      ctx.quadraticCurveTo(-8, -1, 0, -9);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.quadraticCurveTo(4, 1, 2.5, 5.5);
      ctx.quadraticCurveTo(0, 7, -2.5, 5.5);
      ctx.quadraticCurveTo(-4, 1, 0, -3);
      ctx.fill();
    } else if (pk.type === 'weapon_lightning') {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(-5, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-2, 9);
      ctx.lineTo(6, -1.5);
      ctx.lineTo(1, -1.5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#fef3c7';
      [-5.5, 0, 5.5].forEach((bx) => {
        ctx.fillRect(bx - 1.8, -5.5, 3.6, 12);
        ctx.beginPath();
        ctx.arc(bx, -5.5, 1.8, Math.PI, 0);
        ctx.fill();
      });
    }

    if (isHeavy) {
      ctx.font = '700 10px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      const label =
        pk.type === 'weapon_rocket'
          ? 'ROCKET'
          : pk.type === 'weapon_railgun'
          ? 'RAILGUN'
          : pk.type === 'weapon_flamethrower'
          ? 'FLAME'
          : 'TESLA';
      ctx.fillText(label, 0, -21);
    }

    ctx.restore();
  }

  private drawSupplyCrate(
    ctx: CanvasRenderingContext2D,
    crate: SupplyCrate,
    time: number,
    isLow: boolean
  ): void {
    const hs = crate.size / 2;
    const pulse = isLow ? 0.85 : 0.65 + 0.35 * Math.sin(time * 3 + crate.x * 0.05);

    ctx.save();
    ctx.translate(crate.x, crate.y);

    ctx.fillStyle = crate.hitFlash > 0 ? '#f8fafc' : '#263244';
    ctx.strokeStyle = crate.hitFlash > 0 ? '#ffffff' : '#64748b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-hs, -hs, crate.size, crate.size, 6);
    ctx.fill();
    ctx.stroke();

    if (crate.hitFlash <= 0) {
      ctx.strokeStyle = '#3f4f66';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-hs + 6, -hs + 6);
      ctx.lineTo(hs - 6, hs - 6);
      ctx.moveTo(hs - 6, -hs + 6);
      ctx.lineTo(-hs + 6, hs - 6);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = `rgba(251, 191, 36, ${pulse})`;
      ctx.fillRect(-4, -4, 8, 8);
    }

    if (crate.hp < crate.maxHp) {
      const ratio = Math.max(0, crate.hp / crate.maxHp);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
      ctx.fillRect(-hs, -hs - 9, crate.size, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-hs, -hs - 9, crate.size * ratio, 4);
    }

    ctx.restore();
  }

  private drawEnergyWall(
    ctx: CanvasRenderingContext2D,
    wall: WallRect,
    time: number,
    mapId: MapId,
    useBlur: boolean
  ): void {
    const color =
      mapId === 'lava'
        ? wall.color === '#22d3ee'
          ? '#f97316'
          : '#fbbf24'
        : mapId === 'space'
        ? wall.color === '#22d3ee'
          ? '#a78bfa'
          : '#38bdf8'
        : mapId === 'cyber'
        ? wall.color === '#22d3ee'
          ? '#e879f9'
          : '#22d3ee'
        : mapId === 'sky'
        ? wall.color === '#22d3ee'
          ? '#38bdf8'
          : '#34d399'
        : wall.color || '#22d3ee';
    const pulse = 0.72 + 0.28 * Math.sin(time * 5 + wall.x * 0.02);

    ctx.save();
    if (useBlur) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
    }
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(wall.x - 3, wall.y - 3, wall.w + 6, wall.h + 6, 8);
    ctx.fill();

    ctx.globalAlpha = 0.82 * pulse;
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#e0f2fe';
    if (wall.w > wall.h) {
      ctx.fillRect(wall.x + 8, wall.y + wall.h / 2 - 2, wall.w - 16, 4);
    } else {
      ctx.fillRect(wall.x + wall.w / 2 - 2, wall.y + 8, 4, wall.h - 16);
    }
    ctx.restore();

    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    if (wall.w > wall.h) {
      ctx.fillRect(wall.x - 4, wall.y - 4, 14, wall.h + 8);
      ctx.strokeRect(wall.x - 4, wall.y - 4, 14, wall.h + 8);
      ctx.fillRect(wall.x + wall.w - 10, wall.y - 4, 14, wall.h + 8);
      ctx.strokeRect(wall.x + wall.w - 10, wall.y - 4, 14, wall.h + 8);
    } else {
      ctx.fillRect(wall.x - 4, wall.y - 4, wall.w + 8, 14);
      ctx.strokeRect(wall.x - 4, wall.y - 4, wall.w + 8, 14);
      ctx.fillRect(wall.x - 4, wall.y + wall.h - 10, wall.w + 8, 14);
      ctx.strokeRect(wall.x - 4, wall.y + wall.h - 10, wall.w + 8, 14);
    }
  }

  private drawAutoAimReticle(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 2.4);
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
    ctx.lineWidth = 2.2;
    const r = 32;
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      ctx.beginPath();
      ctx.arc(0, 0, r, a - 0.35, a + 0.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    isLocal: boolean,
    time: number,
    overdriveActive: boolean,
    cloakStorm: boolean,
    matchMode: MatchMode,
    quality: GraphicsQuality
  ): void {
    const isLow = quality === 'low';
    const useBlur = quality === 'high';
    const hero = HEROES[p.heroId];
    const skin =
      p.skinId && p.skinId !== 'default'
        ? HERO_SKINS.find((s) => s.id === p.skinId) || null
        : null;
    const bodyColor = p.isZombie
      ? p.zombieKind === 'boss'
        ? '#ef4444'
        : p.zombieKind === 'brute'
          ? '#65a30d'
          : p.zombieKind === 'spitter'
            ? '#bef264'
            : p.zombieKind === 'sprinter'
              ? '#a3e635'
              : '#84cc16'
      : skin?.color || hero.color;
    const tintColor = p.isZombie
      ? p.zombieKind === 'boss'
        ? '#450a0a'
        : p.zombieKind === 'spitter'
          ? '#365314'
          : '#1a2e05'
      : skin?.secondary || hero.darkTint;
    const weapon = WEAPONS[p.weapon];
    const speed = Math.hypot(p.vx, p.vy);
    const moving = speed > 20;
    const stride = moving ? Math.sin(p.walkPhase) * 6 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (!p.isZombie && (p.cloakTimer > 0 || cloakStorm)) {
      ctx.globalAlpha = isLocal ? 0.55 : 0.22;
    }

    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.beginPath();
    ctx.ellipse(2, 10, PLAYER_RADIUS + 1, PLAYER_RADIUS * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // TDM team indicator ring
    if (matchMode === 'tdm' && !p.isZombie) {
      ctx.strokeStyle = p.team === 0 ? 'rgba(34, 211, 238, 0.85)' : 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Comeback Surge glowing aura
    if (p.comebackActive) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 15 + Math.sin(time * 10) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Golden Overdrive aura during chaos event
    if (overdriveActive) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 12 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Burning aura
    if (p.burnTimer > 0) {
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 7 + Math.sin(time * 18) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (p.zombieKind === 'boss') {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS * 1.62 + 7 + Math.sin(time * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isLocal) {
      ctx.strokeStyle = `${bodyColor}66`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (p.shield > 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 5, time * 1.5, time * 1.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (p.spawnShieldTimer > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(p.aimAngle);

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(stride, -10, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-stride, 10, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (p.dashActiveTimer > 0 || p.boostTimer > 0) {
      const trailColor = p.boostTimer > 0 ? '#a78bfa' : bodyColor;
      ctx.fillStyle = trailColor;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(-12, -13);
      ctx.lineTo(-44, 0);
      ctx.lineTo(-12, 13);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    const scale =
      p.isZombie && p.zombieKind === 'boss'
        ? 1.62
        : p.isZombie && p.zombieKind === 'brute'
          ? 1.25
          : 1;
    ctx.scale(scale, scale);
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : tintColor;
    ctx.strokeStyle = p.hitFlashTimer > 0 ? '#ffffff' : bodyColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-13, -18, 22, 36, 10);
    ctx.fill();
    ctx.stroke();

    // Distinct back/shoulder silhouettes for heroes & special zombies
    if (p.isZombie && p.zombieKind === 'spitter') {
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(-10, -7, 5, 0, Math.PI * 2);
      ctx.arc(-10, 7, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.isZombie && p.zombieKind === 'boss') {
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-16, -21, 14, 10, 3);
      ctx.roundRect(-16, 11, 14, 10, 3);
      ctx.fill();
      ctx.stroke();
    } else if (!p.isZombie && p.hitFlashTimer <= 0) {
      if (p.heroId === 'commando') {
        ctx.fillStyle = hero.accent;
        ctx.fillRect(-7, -17, 5, 4);
        ctx.fillRect(-7, 13, 5, 4);
      } else if (p.heroId === 'cyborg') {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-11, -21, 15, 7, 2);
        ctx.roundRect(-11, 14, 15, 7, 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.heroId === 'medic') {
        ctx.fillStyle = '#065f46';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(-18, -8, 7, 16, 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.heroId === 'pyro') {
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.roundRect(-19, -11, 8, 9, 3);
        ctx.roundRect(-19, 2, 8, 9, 3);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-16, -8, 2, 3);
        ctx.fillRect(-16, 5, 2, 3);
      } else if (p.heroId === 'volt') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(-8, -19, 3.2, 0, Math.PI * 2);
        ctx.arc(-8, 19, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(-8, -19, 1.5, 0, Math.PI * 2);
        ctx.arc(-8, 19, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (p.weapon === 'rifle') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(6, 5, 25, 7);
      ctx.fillStyle = weapon.color;
      ctx.fillRect(14, 6.5, 14, 3);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(28, 6, 4, 5);
    } else if (p.weapon === 'shotgun') {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(4, 3.5, 22, 10);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(10, 5.5, 11, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(25, 4.5, 4, 8);
    } else if (p.weapon === 'rocket') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-6, 3, 36, 12);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(2, 4.5, 20, 9);
      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(27, 4, 5, 10);
    } else if (p.weapon === 'railgun') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 5, 36, 8);
      ctx.fillStyle = '#22d3ee';
      if (useBlur) {
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 8;
      }
      ctx.fillRect(10, 6.2, 28, 2);
      ctx.fillRect(10, 9.8, 28, 2);
      if (useBlur) ctx.shadowBlur = 0;
    } else if (p.weapon === 'flamethrower') {
      ctx.fillStyle = '#431407';
      ctx.fillRect(3, 4, 24, 10);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(7, 2.5, 11, 3.5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(25, 5.5, 5, 7);
    } else if (p.weapon === 'lightning') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 4, 26, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(10, 3, 4, 11);
      ctx.fillRect(17, 3, 4, 11);
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(30, 8.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(4, 3, 24, 11);
      ctx.fillStyle = '#e879f9';
      if (useBlur) {
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 7;
      }
      ctx.beginPath();
      ctx.arc(21, 8.5, 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (useBlur) ctx.shadowBlur = 0;
    }

    if (p.muzzleFlashTimer > 0) {
      ctx.save();
      ctx.translate(p.weapon === 'railgun' ? 42 : p.weapon === 'lightning' ? 35 : 34, 8.5);
      const mf =
        p.weapon === 'rocket'
          ? 18
          : p.weapon === 'shotgun' || p.weapon === 'flamethrower'
          ? 14
          : p.weapon === 'plasma' || p.weapon === 'lightning'
          ? 12
          : 9;
      if (!isLow) {
        ctx.fillStyle = weapon.glow;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.ellipse(3, 0, mf * 1.4, mf * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(3, 0, mf, mf * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : '#1e293b';
    ctx.strokeStyle = hero.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hero.accent;
    if (useBlur) {
      ctx.shadowColor = hero.color;
      ctx.shadowBlur = 6;
    }
    ctx.beginPath();
    ctx.roundRect(4.5, -6.5, 6.5, 13, 3);
    ctx.fill();
    if (useBlur) ctx.shadowBlur = 0;

    if (p.zombieKind === 'boss') {
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(1, -13);
      ctx.lineTo(13, -18);
      ctx.lineTo(7, -8);
      ctx.closePath();
      ctx.moveTo(1, 13);
      ctx.lineTo(13, 18);
      ctx.lineTo(7, 8);
      ctx.closePath();
      ctx.fill();
    } else if (!p.isZombie && p.heroId === 'medic') {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-5, -2, 7, 4);
      ctx.fillRect(-3.5, -4, 4, 8);
    } else if (!p.isZombie && p.heroId === 'shadow') {
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-4, -9);
      ctx.lineTo(-4, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.arc(7, -3.5, 1.9, 0, Math.PI * 2);
      ctx.arc(7, 3.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (!p.isZombie && p.heroId === 'cyborg') {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(7.5, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    const barW = p.zombieKind === 'boss' ? 76 : 46;
    const barY = p.zombieKind === 'boss' ? -52 : -36;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 1, barY - 1, barW + 2, 7, 3);
    ctx.fill();

    const hpPct = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = p.zombieKind === 'boss' ? '#ef4444' : hpPct > 0.5 ? '#34d399' : hpPct > 0.25 ? '#fbbf24' : '#fb7185';
    ctx.beginPath();
    ctx.roundRect(-barW / 2, barY, barW * hpPct, 5, 2.5);
    ctx.fill();

    if (p.shield > 0) {
      const shPct = Math.max(0, Math.min(1, p.shield / p.maxShield));
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-barW / 2, barY - 3.5, barW * shPct, 2.5);
    }

    ctx.font = '600 11px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    if (!isLow) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillText(`L${p.level} ${p.name}`, 0, barY - 6);
    }
    ctx.fillStyle = isLocal ? '#e0f2fe' : '#e2e8f0';
    ctx.fillText(`L${p.level} ${p.name}`, 0, barY - 7);

    if (p.reloading) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 14, -Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        PLAYER_RADIUS + 14,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * p.reloadProgress
      );
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEmoteBubble(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    time: number,
    useBlur: boolean
  ): void {
    if (!p.activeEmote) return;
    const spec = EMOTE_MAP[p.activeEmote.emote];
    const ratio = p.activeEmote.timer / p.activeEmote.maxTimer;
    const popScale = ratio > 0.85 ? 1 + (ratio - 0.85) * 2.2 : 1;
    const alpha = Math.min(1, ratio * 3.5);
    const bob = Math.sin(time * 8) * 3;

    ctx.save();
    ctx.translate(p.x, p.y - 68 + bob);
    ctx.scale(popScale, popScale);
    ctx.globalAlpha = alpha;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2.2;
    if (useBlur) {
      ctx.shadowColor = spec.color;
      ctx.shadowBlur = 10;
    }
    ctx.beginPath();
    ctx.roundRect(-22, -20, 44, 34, 12);
    ctx.fill();
    ctx.stroke();

    if (useBlur) ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.moveTo(-6, 13);
    ctx.lineTo(6, 13);
    ctx.lineTo(0, 21);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (p.activeEmote.emote === 'gg') {
      ctx.font = '800 17px "Barlow Condensed", sans-serif';
      ctx.fillStyle = spec.color;
      ctx.fillText('GG', 0, -3);
    } else {
      ctx.font = '20px sans-serif';
      ctx.fillText(spec.display, 0, -2);
    }

    ctx.restore();
  }

  private drawBeam(ctx: CanvasRenderingContext2D, b: BeamEffect, useBlur: boolean): void {
    const t = Math.max(0, b.life / b.maxLife);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      if (b.jagged) {
        const segs = 7;
        const dx = b.x2 - b.x1;
        const dy = b.y2 - b.y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        for (let i = 1; i < segs; i++) {
          const frac = i / segs;
          const jitter = Math.sin(i * 19.3 + b.life * 90) * 12;
          ctx.lineTo(b.x1 + dx * frac + nx * jitter, b.y1 + dy * frac + ny * jitter);
        }
      }
      ctx.lineTo(b.x2, b.y2);
    };
    ctx.globalAlpha = t * 0.56;
    ctx.strokeStyle = b.glow;
    ctx.lineWidth = b.width * (useBlur ? 2.6 : 3.1) * t;
    if (useBlur) {
      ctx.shadowColor = b.glow;
      ctx.shadowBlur = 14;
    }
    trace();
    ctx.stroke();

    if (useBlur) ctx.shadowBlur = 0;
    ctx.globalAlpha = t;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, b.width * 0.85 * t);
    trace();
    ctx.stroke();
    ctx.restore();
  }

  private drawGrenade(
    ctx: CanvasRenderingContext2D,
    g: GrenadeEntity,
    time: number,
    useBlur: boolean
  ): void {
    const urgency = 1 - g.fuse / g.maxFuse;
    const blink = Math.sin(time * (8 + urgency * 28)) > 0;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y + 4, Math.max(6, 10 - g.z * 0.08), Math.max(3, 5 - g.z * 0.04), 0, 0, Math.PI * 2);
    ctx.fill();

    if (g.isBlackHole) {
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(g.x, g.y, 110 + Math.sin(time * 8) * 8, time * 3.5, time * 3.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (g.fuse < 0.65) {
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.35 + (0.65 - g.fuse) * 0.7})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.splashRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(g.x, g.y - g.z);
    ctx.rotate(g.rotation);
    ctx.fillStyle = g.isBlackHole ? '#0f031c' : '#334155';
    ctx.strokeStyle = g.isBlackHole ? '#c084fc' : blink ? '#fb7185' : '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, g.isBlackHole ? 11 : 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = g.isBlackHole ? '#a855f7' : blink ? '#ef4444' : '#7f1d1d';
    if (useBlur && (blink || g.isBlackHole)) {
      ctx.shadowColor = g.isBlackHole ? '#a855f7' : '#ef4444';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.arc(0, 0, g.isBlackHole ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    proj: Projectile,
    quality: GraphicsQuality
  ): void {
    const isLow = quality === 'low';
    const useBlur = quality === 'high';
    ctx.save();
    if (proj.weapon === 'rocket') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);

      ctx.fillStyle = '#fef08a';
      if (useBlur) {
        ctx.shadowColor = '#ea580c';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-22 - Math.random() * 8, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();

      if (useBlur) ctx.shadowBlur = 0;
      ctx.fillStyle = '#334155';
      ctx.fillRect(-10, -5, 16, 10);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(6, -5);
      ctx.lineTo(15, 0);
      ctx.lineTo(6, 5);
      ctx.closePath();
      ctx.fill();
    } else if (proj.weapon === 'plasma') {
      if (isLow) {
        ctx.fillStyle = proj.glow;
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const sprite = this.getGlowSprite(proj.glow);
        if (sprite) {
          const gs = proj.radius * 4.2;
          ctx.drawImage(sprite, proj.x - gs / 2, proj.y - gs / 2, gs, gs);
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (proj.isFlame || proj.weapon === 'flamethrower') {
      const t = Math.max(0, proj.life / proj.maxLife);
      ctx.globalAlpha = 0.45 + t * 0.45;
      ctx.fillStyle = t > 0.55 ? '#fde047' : t > 0.28 ? '#f97316' : '#dc2626';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius * (1.35 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const ang = Math.atan2(proj.vy, proj.vx);
      const len = proj.weapon === 'rifle' ? 24 : 13;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      ctx.strokeStyle = proj.trailColor || proj.glow;
      ctx.lineWidth = Math.max(proj.weapon === 'rifle' ? 6 : 5, proj.radius * 1.15);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.58;
      ctx.beginPath();
      ctx.moveTo(proj.x, proj.y);
      ctx.lineTo(proj.x - dx * len, proj.y - dy * len);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(proj.weapon === 'rifle' ? 2.8 : 2.2, proj.radius * 0.5);
      ctx.beginPath();
      ctx.moveTo(proj.x, proj.y);
      ctx.lineTo(proj.x - dx * (len * 0.65), proj.y - dy * (len * 0.65));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: Particle, useBlur: boolean): void {
    const t = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = pt.alpha * t;

    if (pt.kind === 'ring') {
      const r = pt.size * (1 + (1 - t) * 1.45);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.5, 6 * t);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'spark' || pt.kind === 'electric') {
      const r = Math.max(1.2, pt.size * t);
      ctx.fillStyle = pt.color;
      if (useBlur) {
        // Fast soft outer halo instead of expensive per-particle shadowBlur
        ctx.globalAlpha = pt.alpha * t * 0.28;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = pt.alpha * t;
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'fire') {
      ctx.fillStyle = t > 0.55 ? '#fde047' : t > 0.25 ? '#f97316' : '#dc2626';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.8, pt.size * (1.3 - t * 0.35)), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'heal') {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 1.8, pt.y - 5, 3.6, 10);
      ctx.fillRect(pt.x - 5, pt.y - 1.8, 10, 3.6);
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.25 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloatingText(ctx: CanvasRenderingContext2D, ft: FloatingText, isLow: boolean): void {
    const t = Math.max(0, ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.6);
    ctx.font = `700 ${Math.round(16 * ft.scale)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    if (!isLow || ft.scale >= 1.2) {
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
    }
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  private drawCircularRadar(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: RenderState,
    localPlayer: PlayerState | null,
    isLow: boolean
  ): void {
    const isShortLandscape = height < 460;
    const isNarrowPortrait = width < 480;
    const radius = isNarrowPortrait ? 38 : isShortLandscape ? 42 : width < 960 ? 50 : 60;
    const padLeft = Math.max(isShortLandscape || isNarrowPortrait ? 10 : 16, state.safeLeft ?? 0);
    const padTop = Math.max(isShortLandscape || isNarrowPortrait ? 8 : 14, state.safeTop ?? 0);
    const cx = padLeft + radius;
    const cy = padTop + radius;
    const originX = localPlayer?.x ?? ARENA_WIDTH / 2;
    const originY = localPlayer?.y ?? ARENA_HEIGHT / 2;
    const scale = radius / 680;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6, 12, 24, 0.84)';
    ctx.fill();
    ctx.save();
    ctx.clip();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.36, 0, Math.PI * 2);
    ctx.arc(cx, cy, radius * 0.7, 0, Math.PI * 2);
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    if (!isLow) {
      const sweep = (state.time * 2.1) % (Math.PI * 2);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, sweep - 0.52, sweep);
      ctx.closePath();
      ctx.fill();
    }

    for (const w of ARENA_WALLS) {
      ctx.fillStyle = w.kind === 'energy' ? 'rgba(34, 211, 238, 0.52)' : 'rgba(100, 116, 139, 0.65)';
      ctx.fillRect(
        cx + (w.x - originX) * scale,
        cy + (w.y - originY) * scale,
        Math.max(1.5, w.w * scale),
        Math.max(1.5, w.h * scale)
      );
    }

    for (const mw of state.movingWalls) {
      ctx.fillStyle = 'rgba(232, 121, 249, 0.65)';
      ctx.fillRect(
        cx + (mw.x - originX) * scale,
        cy + (mw.y - originY) * scale,
        Math.max(2, mw.w * scale),
        Math.max(2, mw.h * scale)
      );
    }

    if (state.kothZone) {
      const kz = state.kothZone;
      ctx.strokeStyle =
        kz.ownerTeam === 0 ? '#22d3ee' : kz.ownerTeam === 1 ? '#fb7185' : '#facc15';
      ctx.fillStyle =
        kz.ownerTeam === 0
          ? 'rgba(34, 211, 238, 0.22)'
          : kz.ownerTeam === 1
          ? 'rgba(251, 113, 133, 0.22)'
          : 'rgba(250, 204, 21, 0.2)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx + (kz.x - originX) * scale, cy + (kz.y - originY) * scale, Math.max(4, kz.radius * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Active lava pools & boost pads on radar
    for (const pool of state.lavaPools) {
      if (pool.phase === 'idle') continue;
      ctx.fillStyle = pool.phase === 'active' ? 'rgba(249, 115, 22, 0.75)' : 'rgba(251, 146, 60, 0.38)';
      ctx.beginPath();
      ctx.arc(cx + (pool.x - originX) * scale, cy + (pool.y - originY) * scale, pool.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const sd of state.supplyDrops) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(cx + (sd.x - originX) * scale, cy + (sd.y - originY) * scale, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      cx + (0 - originX) * scale,
      cy + (0 - originY) * scale,
      ARENA_WIDTH * scale,
      ARENA_HEIGHT * scale
    );

    for (const pod of HEALTH_PODS) {
      ctx.fillStyle = 'rgba(52, 211, 153, 0.65)';
      ctx.beginPath();
      ctx.arc(cx + (pod.x - originX) * scale, cy + (pod.y - originY) * scale, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pk of state.pickups) {
      if (!pk.active) continue;
      if (pk.type.startsWith('weapon_')) {
        ctx.fillStyle =
          pk.type === 'weapon_rocket'
            ? '#fb923c'
            : pk.type === 'weapon_railgun'
            ? '#67e8f9'
            : pk.type === 'weapon_flamethrower'
            ? '#f97316'
            : '#a5f3fc';
        ctx.fillRect(cx + (pk.x - originX) * scale - 2.5, cy + (pk.y - originY) * scale - 2.5, 5, 5);
      }
    }

    if (state.zone.active) {
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(
        cx + (state.zone.centerX - originX) * scale,
        cy + (state.zone.centerY - originY) * scale,
        Math.max(2, state.zone.radius * scale),
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    for (const p of state.players) {
      if (!p.alive) continue;
      const isLocal = p.id === state.localId;
      let bx = cx + (p.x - originX) * scale;
      let by = cy + (p.y - originY) * scale;
      if (!isLocal) {
        const d = Math.hypot(bx - cx, by - cy);
        if (d > radius - 5) {
          bx = cx + ((bx - cx) / d) * (radius - 5);
          by = cy + ((by - cy) / d) * (radius - 5);
        }
        const isAlly =
          state.matchMode === 'tdm' && localPlayer && p.team === localPlayer.team;
        ctx.fillStyle = isAlly ? '#22d3ee' : p.isZombie ? '#a3e635' : '#fb7185';
        ctx.beginPath();
        ctx.arc(bx, by, p.isZombie ? 2.8 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.aimAngle);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-4, -3.5);
        ctx.lineTo(-2.5, 0);
        ctx.lineTo(-4, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    ctx.strokeStyle = state.outsideZone ? 'rgba(251, 113, 133, 0.8)' : 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}
