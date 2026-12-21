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
import {
  ActiveChaosEvent,
  BeamEffect,
  BoostPad,
  DangerZoneState,
  DirectionalDamage,
  FloatingText,
  GraphicsQuality,
  GrenadeEntity,
  HealthPod,
  LavaPool,
  MapId,
  MeteorTelegraph,
  Particle,
  Pickup,
  PlayerState,
  Projectile,
  SupplyCrate,
  SupplyDropTelegraph,
  WallRect,
} from './types';

const HIT_MARKER_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const SPAWN_COLORS = ['#22d3ee', '#f59e0b', '#c084fc', '#34d399'];

export interface RenderState {
  mapId: MapId;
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
    } else {
      grad.addColorStop(0, '#475569');
      grad.addColorStop(0.5, '#334155');
      grad.addColorStop(1, '#1e293b');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(wall.x, wall.y, wall.w, wall.h, 5);
    ctx.fill();

    ctx.strokeStyle = mapId === 'lava' ? '#785f59' : '#64748b';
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
    } else {
      this.paintNeonFloor(ctx);
    }

    // Pre-bake static metal wall drop shadows directly onto the offscreen floor cache
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    for (let i = 0; i < ARENA_WALLS.length; i++) {
      const wall = ARENA_WALLS[i];
      if (wall.kind === 'metal') ctx.fillRect(wall.x + 8, wall.y + 10, wall.w, wall.h);
    }

    // Pre-bake static health pod base discs
    for (let i = 0; i < HEALTH_PODS.length; i++) {
      const pod = HEALTH_PODS[i];
      ctx.fillStyle = '#0f2424';
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    this.floorCaches[mapId] = c;
    return c;
  }

  private paintNeonFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      120,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.65
    );
    baseGrad.addColorStop(0, '#142033');
    baseGrad.addColorStop(0.6, '#0d1526');
    baseGrad.addColorStop(1, '#080e1a');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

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
      g.addColorStop(0, 'rgba(30, 56, 44, 0.72)');
      g.addColorStop(0.65, 'rgba(24, 44, 36, 0.42)');
      g.addColorStop(1, 'rgba(24, 44, 36, 0)');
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
      dg.addColorStop(0, 'rgba(54, 46, 40, 0.34)');
      dg.addColorStop(0.65, 'rgba(42, 37, 36, 0.18)');
      dg.addColorStop(1, 'rgba(42, 37, 36, 0)');
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(1, d.ry / d.rx);
      ctx.beginPath();
      ctx.arc(0, 0, d.rx, 0, Math.PI * 2);
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.restore();
    }

    this.paintFloorNoiseAndGrid(ctx, 'rgba(56, 189, 248, 0.06)', 'rgba(56, 189, 248, 0.16)', '#22d3ee');
  }

  private paintLavaFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      100,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.65
    );
    baseGrad.addColorStop(0, '#2b1b18');
    baseGrad.addColorStop(0.6, '#1f1413');
    baseGrad.addColorStop(1, '#130b0b');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle glowing magma seams across basalt slabs
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.24)';
    ctx.lineWidth = 3;
    const cracks = [
      [[80, 380], [210, 420], [340, 390], [450, 470]],
      [[ARENA_WIDTH - 90, 360], [ARENA_WIDTH - 240, 400], [ARENA_WIDTH - 360, 370]],
      [[580, 80], [640, 170], [720, 140], [780, 260]],
      [[600, ARENA_HEIGHT - 80], [680, ARENA_HEIGHT - 160], [760, ARENA_HEIGHT - 130]],
    ];
    for (const c of cracks) {
      ctx.beginPath();
      c.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }

    // Scorched slag pools near corners
    const glowSpots = [
      { x: 200, y: 180, r: 170 },
      { x: ARENA_WIDTH - 200, y: ARENA_HEIGHT - 180, r: 170 },
      { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, r: 220 },
    ];
    for (const s of glowSpots) {
      const g = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, s.r);
      g.addColorStop(0, 'rgba(234, 88, 12, 0.16)');
      g.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.paintFloorNoiseAndGrid(ctx, 'rgba(251, 146, 60, 0.065)', 'rgba(251, 146, 60, 0.18)', '#f97316');
  }

  private paintSpaceFloor(ctx: CanvasRenderingContext2D): void {
    const baseGrad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      100,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.65
    );
    baseGrad.addColorStop(0, '#1e273e');
    baseGrad.addColorStop(0.65, '#131a2f');
    baseGrad.addColorStop(1, '#0b1022');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Sleek brushed metallic orbital bulkhead corridors
    ctx.fillStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.fillRect(100, 100, ARENA_WIDTH - 200, 90);
    ctx.fillRect(100, ARENA_HEIGHT - 190, ARENA_WIDTH - 200, 90);
    ctx.fillRect(190, 260, 150, ARENA_HEIGHT - 520);
    ctx.fillRect(ARENA_WIDTH - 340, 260, 150, ARENA_HEIGHT - 520);

    // Starlight rim dots near perimeter
    let seed = 8831;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 160; i++) {
      const sx = rand() * ARENA_WIDTH;
      const sy = rand() * ARENA_HEIGHT;
      if (sx > 120 && sx < ARENA_WIDTH - 120 && sy > 120 && sy < ARENA_HEIGHT - 120) continue;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(226, 232, 240, 0.45)' : 'rgba(167, 139, 250, 0.45)';
      ctx.fillRect(sx, sy, 2, 2);
    }

    this.paintFloorNoiseAndGrid(ctx, 'rgba(167, 139, 250, 0.075)', 'rgba(196, 181, 253, 0.18)', '#a78bfa');
  }

  private paintFloorNoiseAndGrid(
    ctx: CanvasRenderingContext2D,
    gridColor: string,
    crossColor: string,
    rimColor: string
  ): void {
    const tile = 70;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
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

    ctx.strokeStyle = crossColor;
    ctx.lineWidth = 1.2;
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

    const cx = ARENA_WIDTH / 2;
    const cy = ARENA_HEIGHT / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = `${rimColor}2c`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `${rimColor}18`;
    ctx.lineWidth = 14;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 4 && i < SPAWN_POINTS.length; i++) {
      const sp = SPAWN_POINTS[i];
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.strokeStyle = `${SPAWN_COLORS[i]}33`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `${SPAWN_COLORS[i]}0d`;
      ctx.fill();
      ctx.strokeStyle = `${SPAWN_COLORS[i]}44`;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, ARENA_WIDTH - 18, ARENA_HEIGHT - 18);

    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(20, 20, ARENA_WIDTH - 40, ARENA_HEIGHT - 40);

    ctx.fillStyle = `${rimColor}55`;
    for (let x = 30; x < ARENA_WIDTH - 40; x += 60) {
      ctx.fillRect(x, 4, 24, 6);
      ctx.fillRect(x, ARENA_HEIGHT - 10, 24, 6);
    }
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState): void {
    const q = state.quality;
    const isLow = q === 'low';
    const useBlur = q === 'high';

    ctx.fillStyle = state.mapId === 'lava' ? '#0e0707' : state.mapId === 'space' ? '#070a18' : '#050a14';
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

    // Map-specific hazards: Lava Pools & Space Station Boost Pads
    for (let i = 0; i < state.lavaPools.length; i++) {
      this.drawLavaPool(ctx, state.lavaPools[i], state.time, useBlur, isLow);
    }
    for (let i = 0; i < state.boostPads.length; i++) {
      this.drawBoostPad(ctx, state.boostPads[i], state.time, isLow);
    }

    for (let i = 0; i < HEALTH_PODS.length; i++) {
      this.drawHealthPod(ctx, HEALTH_PODS[i], state.time, q);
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
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.alive) this.drawPlayer(ctx, p, p.id === state.localId, state.time, overdriveActive, q);
    }

    for (let i = 0; i < state.crates.length; i++) {
      const crate = state.crates[i];
      if (crate.hp > 0) this.drawSupplyCrate(ctx, crate, state.time, isLow);
    }

    // Pre-rendered static metal walls in one drawImage call
    const wallCache = this.getMetalWallCache(state.mapId);
    if (wallCache) ctx.drawImage(wallCache, 0, 0);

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

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#a78bfa';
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
    ctx.strokeStyle = '#67e8f9';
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
    const isHeavy = pk.type === 'weapon_rocket' || pk.type === 'weapon_railgun';
    const color =
      pk.type === 'health'
        ? '#34d399'
        : pk.type === 'shield'
        ? '#38bdf8'
        : pk.type === 'weapon_rocket'
        ? '#fb923c'
        : pk.type === 'weapon_railgun'
        ? '#67e8f9'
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
      ctx.fillText(pk.type === 'weapon_rocket' ? 'ROCKET' : 'RAILGUN', 0, -21);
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
    quality: GraphicsQuality
  ): void {
    const isLow = quality === 'low';
    const useBlur = quality === 'high';
    const hero = HEROES[p.heroId];
    const weapon = WEAPONS[p.weapon];
    const speed = Math.hypot(p.vx, p.vy);
    const moving = speed > 20;
    const stride = moving ? Math.sin(p.walkPhase) * 6 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.beginPath();
    ctx.ellipse(2, 10, PLAYER_RADIUS + 1, PLAYER_RADIUS * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Golden Overdrive aura during chaos event
    if (overdriveActive) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS + 12 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isLocal) {
      ctx.strokeStyle = `${hero.color}66`;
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
      const trailColor = p.boostTimer > 0 ? '#a78bfa' : hero.color;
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

    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : hero.darkTint;
    ctx.strokeStyle = p.hitFlashTimer > 0 ? '#ffffff' : hero.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-13, -18, 22, 36, 10);
    ctx.fill();
    ctx.stroke();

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
      ctx.translate(p.weapon === 'railgun' ? 42 : 34, 8.5);
      const mf =
        p.weapon === 'rocket' ? 18 : p.weapon === 'shotgun' ? 14 : p.weapon === 'plasma' ? 12 : 9;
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

    if (p.heroId === 'medic') {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-5, -2, 7, 4);
      ctx.fillRect(-3.5, -4, 4, 8);
    }

    ctx.restore();

    const barW = 46;
    const barY = -36;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 1, barY - 1, barW + 2, 7, 3);
    ctx.fill();

    const hpPct = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = hpPct > 0.5 ? '#34d399' : hpPct > 0.25 ? '#fbbf24' : '#fb7185';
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
    ctx.globalAlpha = t * 0.52;
    ctx.strokeStyle = b.glow;
    ctx.lineWidth = b.width * (useBlur ? 2.6 : 3.1) * t;
    if (useBlur) {
      ctx.shadowColor = b.glow;
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();

    if (useBlur) ctx.shadowBlur = 0;
    ctx.globalAlpha = t;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, b.width * 0.85 * t);
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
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

    if (g.fuse < 0.65) {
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
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = blink ? '#fb7185' : '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = blink ? '#ef4444' : '#7f1d1d';
    if (useBlur && blink) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 10;
    }
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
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
    } else {
      const ang = Math.atan2(proj.vy, proj.vx);
      const len = proj.weapon === 'rifle' ? 24 : 13;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      ctx.strokeStyle = proj.glow;
      ctx.lineWidth = proj.weapon === 'rifle' ? 6 : 5;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.moveTo(proj.x, proj.y);
      ctx.lineTo(proj.x - dx * len, proj.y - dy * len);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = proj.weapon === 'rifle' ? 2.8 : 2.2;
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
      ctx.fillStyle = pt.color;
      if (useBlur) {
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 6;
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.2, pt.size * t), 0, Math.PI * 2);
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
      if (pk.type === 'weapon_rocket' || pk.type === 'weapon_railgun') {
        ctx.fillStyle = pk.type === 'weapon_rocket' ? '#fb923c' : '#67e8f9';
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
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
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
