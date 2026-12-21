import React, { useRef, useState } from 'react';
import { Bomb, Crosshair, RefreshCw, Repeat, Wind } from 'lucide-react';
import { WEAPONS } from '../game/constants';
import { WeaponId } from '../game/types';

interface TouchControlsProps {
  weapon: WeaponId;
  unlockedWeapons: WeaponId[];
  mag: number;
  magMax: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  grenadeCooldown: number;
  grenadeMaxCooldown: number;
  onMove: (dx: number, dy: number) => void;
  onAimVector: (active: boolean, dx: number, dy: number) => void;
  onFireChange: (firing: boolean) => void;
  onTapShot: () => void;
  onDash: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onSwapWeapon: () => void;
}

const STICK_RADIUS = 42;
const AIM_DRAG_RADIUS = 48;

export const TouchControls: React.FC<TouchControlsProps> = ({
  weapon,
  unlockedWeapons,
  mag,
  magMax,
  reserve,
  reloading,
  reloadProgress,
  dashCooldown,
  dashMaxCooldown,
  grenadeCooldown,
  grenadeMaxCooldown,
  onMove,
  onAimVector,
  onFireChange,
  onTapShot,
  onDash,
  onReload,
  onGrenade,
  onSwapWeapon,
}) => {
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const moveOriginRef = useRef<{ x: number; y: number } | null>(null);
  const movePointerId = useRef<number | null>(null);

  const aimPadRef = useRef<HTMLDivElement | null>(null);
  const aimOriginRef = useRef<{ x: number; y: number } | null>(null);
  const aimPointerId = useRef<number | null>(null);

  const firePointerId = useRef<number | null>(null);
  const fireStartRef = useRef<number>(0);

  const [moveStick, setMoveStick] = useState<{
    active: boolean;
    baseX: number;
    baseY: number;
    knobX: number;
    knobY: number;
  }>({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 });

  const [aimDrag, setAimDrag] = useState<{
    active: boolean;
    baseX: number;
    baseY: number;
    knobX: number;
    knobY: number;
    angleDeg: number;
    dist: number;
  }>({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0, angleDeg: 0, dist: 0 });

  const [fireActive, setFireActive] = useState(false);

  const wSpec = WEAPONS[weapon];
  const dashReady = dashCooldown <= 0.05;
  const dashPct = dashMaxCooldown > 0 ? Math.max(0, Math.min(1, dashCooldown / dashMaxCooldown)) : 0;
  const grenadeReady = grenadeCooldown <= 0.05;
  const grenadePct =
    grenadeMaxCooldown > 0 ? Math.max(0, Math.min(1, grenadeCooldown / grenadeMaxCooldown)) : 0;

  const clampVector = (
    cx: number,
    cy: number,
    clientX: number,
    clientY: number,
    radius: number
  ) => {
    let dx = clientX - cx;
    let dy = clientY - cy;
    const rawDist = Math.hypot(dx, dy);
    if (rawDist > radius) {
      dx = (dx / rawDist) * radius;
      dy = (dy / rawDist) * radius;
    }
    return { dx, dy, nx: dx / radius, ny: dy / radius, dist: Math.min(rawDist, radius), rawDist };
  };

  // --- Shifted Inward/Upward Movement Joystick (off bottom bezel) ---
  const onMoveStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (movePointerId.current !== null || !moveZoneRef.current) return;
    movePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = moveZoneRef.current.getBoundingClientRect();
    const pad = 48;
    const localX = Math.max(pad, Math.min(rect.width - pad, e.clientX - rect.left));
    const localY = Math.max(pad, Math.min(rect.height - pad, e.clientY - rect.top));
    moveOriginRef.current = { x: rect.left + localX, y: rect.top + localY };
    setMoveStick({ active: true, baseX: localX, baseY: localY, knobX: 0, knobY: 0 });
    onMove(0, 0);
  };

  const onMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId || !moveOriginRef.current) return;
    const { dx, dy, nx, ny } = clampVector(
      moveOriginRef.current.x,
      moveOriginRef.current.y,
      e.clientX,
      e.clientY,
      STICK_RADIUS
    );
    setMoveStick((prev) => ({ ...prev, knobX: dx, knobY: dy }));
    onMove(nx, ny);
  };

  const onMoveEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    movePointerId.current = null;
    moveOriginRef.current = null;
    setMoveStick({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 });
    onMove(0, 0);
  };

  // --- PUBG-Style Dedicated Right-Side ROTATE / AIM Drag Pad ---
  const onAimPadStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (aimPointerId.current !== null || !aimPadRef.current) return;
    aimPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = aimPadRef.current.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    aimOriginRef.current = { x: e.clientX, y: e.clientY };
    setAimDrag({
      active: true,
      baseX: localX,
      baseY: localY,
      knobX: 0,
      knobY: 0,
      angleDeg: 0,
      dist: 0,
    });
    onAimVector(true, 0, 0);
  };

  const onAimPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId || !aimOriginRef.current) return;
    const { dx, dy, nx, ny, dist, rawDist } = clampVector(
      aimOriginRef.current.x,
      aimOriginRef.current.y,
      e.clientX,
      e.clientY,
      AIM_DRAG_RADIUS
    );
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    setAimDrag((prev) => ({ ...prev, knobX: dx, knobY: dy, angleDeg, dist }));
    if (rawDist > 6) {
      onAimVector(true, nx, ny);
    }
  };

  const onAimPadEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return;
    aimPointerId.current = null;
    aimOriginRef.current = null;
    setAimDrag({
      active: false,
      baseX: 0,
      baseY: 0,
      knobX: 0,
      knobY: 0,
      angleDeg: 0,
      dist: 0,
    });
    onAimVector(false, 0, 0);
  };

  // --- Dedicated Upper/Mid-Left FIRE Trigger (press & hold auto-fire, quick tap shot) ---
  const onFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (firePointerId.current !== null) return;
    firePointerId.current = e.pointerId;
    fireStartRef.current = performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
    setFireActive(true);
    onFireChange(true);
  };

  const onFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    firePointerId.current = null;
    const heldMs = performance.now() - fireStartRef.current;
    setFireActive(false);
    onFireChange(false);
    if (heldMs < 150) {
      onTapShot();
    }
  };

  const circ = 2 * Math.PI * 24;

  return (
    <div className="touch-none-strict pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* Upper/Mid-Left Dedicated FIRE Button (PUBG Mobile left-thumb trigger) */}
      <button
        type="button"
        data-ui-control="true"
        onPointerDown={onFireDown}
        onPointerUp={onFireUp}
        onPointerCancel={onFireUp}
        aria-label="Fire weapon"
        className="touch-none-strict pointer-events-auto fixed bottom-[188px] left-5 flex h-16 w-16 flex-col items-center justify-center rounded-full backdrop-blur-md transition-transform active:scale-92 sm:left-7 lg:bottom-[238px] lg:left-9 lg:h-[74px] lg:w-[74px] landscape:bottom-[180px] landscape:left-6 portrait:bottom-[31%]"
        style={{
          marginLeft: 'env(safe-area-inset-left)',
          backgroundColor: fireActive ? wSpec.color : `${wSpec.color}2e`,
          boxShadow: fireActive
            ? `0 0 0 2.5px #ffffff, 0 0 28px ${wSpec.glow}`
            : `0 0 0 2px ${wSpec.color}cc, 0 8px 24px -8px ${wSpec.glow}`,
        }}
      >
        <Crosshair className="h-5 w-5 text-white drop-shadow lg:h-6 lg:w-6" />
        <span className="font-display mt-0.5 text-[11px] font-extrabold leading-none tracking-wider text-white drop-shadow">
          FIRE
        </span>
      </button>

      {/* Left Movement Joystick Zone — Shifted Inward & Upward away from the bottom bezel */}
      <div
        ref={moveZoneRef}
        data-ui-control="true"
        onPointerDown={onMoveStart}
        onPointerMove={onMoveMove}
        onPointerUp={onMoveEnd}
        onPointerCancel={onMoveEnd}
        className="touch-none-strict pointer-events-auto fixed bottom-[44px] left-[22px] h-[126px] w-[176px] sm:left-[32px] lg:bottom-[64px] lg:left-[42px] lg:h-[156px] lg:w-[210px] portrait:bottom-[11%] portrait:h-[144px] portrait:w-[164px]"
        style={{
          marginLeft: 'env(safe-area-inset-left)',
          marginBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {moveStick.active ? (
          <div
            className="pointer-events-none absolute flex h-[106px] w-[106px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/44 ring-2 ring-cyan-400/60 backdrop-blur-[2px]"
            style={{ left: moveStick.baseX, top: moveStick.baseY }}
          >
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/12" />
            <div
              className="pointer-events-none h-11 w-11 rounded-full bg-cyan-400/88 shadow-[0_0_20px_rgba(34,211,238,0.65)] ring-2 ring-white/85"
              style={{
                transform: `translate3d(${moveStick.knobX}px, ${moveStick.knobY}px, 0)`,
              }}
            />
          </div>
        ) : (
          <div className="pointer-events-none absolute left-3 top-1/2 flex h-[104px] w-[104px] -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/32 ring-2 ring-cyan-400/32 backdrop-blur-[2px] lg:h-[118px] lg:w-[118px]">
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
            <div className="pointer-events-none flex h-11 w-11 items-center justify-center rounded-full bg-slate-200/20 ring-2 ring-cyan-300/60 lg:h-12 lg:w-12">
              <span className="font-mono-num text-[8px] font-bold tracking-wider text-cyan-200/85">
                MOVE
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Right-Middle PUBG-Style Dedicated ROTATE / AIM Drag Pad */}
      <div
        ref={aimPadRef}
        data-ui-control="true"
        onPointerDown={onAimPadStart}
        onPointerMove={onAimPadMove}
        onPointerUp={onAimPadEnd}
        onPointerCancel={onAimPadEnd}
        className={`touch-none-strict pointer-events-auto fixed bottom-[48px] right-[118px] top-[102px] w-[32vw] max-w-[340px] rounded-2xl transition-colors sm:right-[126px] lg:bottom-[72px] lg:right-[142px] lg:top-[110px] portrait:bottom-[12%] portrait:right-[114px] portrait:top-[38%] portrait:w-[40vw] ${
          aimDrag.active
            ? 'bg-cyan-400/[0.06] ring-1 ring-cyan-400/40'
            : 'bg-slate-950/[0.12] ring-1 ring-white/[0.12]'
        }`}
        style={{
          marginRight: 'env(safe-area-inset-right)',
        }}
      >
        {aimDrag.active ? (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: aimDrag.baseX, top: aimDrag.baseY }}
          >
            {/* Outer floating anchor ring */}
            <div
              className="flex h-[108px] w-[108px] items-center justify-center rounded-full bg-slate-950/32 backdrop-blur-[1px]"
              style={{ boxShadow: `0 0 0 1.5px ${wSpec.color}88` }}
            >
              {/* Direction vector line */}
              {aimDrag.dist > 6 && (
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 h-[2px] origin-left rounded-full"
                  style={{
                    width: `${aimDrag.dist}px`,
                    backgroundColor: wSpec.color,
                    transform: `translateY(-50%) rotate(${aimDrag.angleDeg}deg)`,
                  }}
                />
              )}
              {/* Floating aim knob */}
              <div
                className="pointer-events-none flex h-9 w-9 items-center justify-center rounded-full ring-2 ring-white/90"
                style={{
                  transform: `translate3d(${aimDrag.knobX}px, ${aimDrag.knobY}px, 0)`,
                  backgroundColor: `${wSpec.color}bb`,
                  boxShadow: `0 0 20px ${wSpec.glow}`,
                }}
              >
                <Crosshair className="h-4 w-4 text-white" />
              </div>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center opacity-70">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-950/45"
              style={{ boxShadow: `0 0 0 1.5px ${wSpec.color}66` }}
            >
              <Crosshair className="h-5 w-5" style={{ color: wSpec.color }} />
            </div>
            <span className="font-mono-num text-[9px] font-bold tracking-[0.16em] text-slate-200/85">
              ROTATE / AIM
            </span>
          </div>
        )}
      </div>

      {/* Grouped Right-Edge Action Cluster (compact 2-col grid, elevated neatly beside ROTATE/AIM pad, off bottom bezel & clear of top HUD) */}
      <div
        className="touch-none-strict pointer-events-auto fixed bottom-[52px] right-3 grid grid-cols-2 items-center gap-1.5 sm:right-4 lg:bottom-[74px] lg:right-6 lg:gap-2 portrait:bottom-[13%]"
        style={{
          marginRight: 'env(safe-area-inset-right)',
          marginBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {/* Weapon Switch Pill (spans both columns) */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSwapWeapon();
          }}
          aria-label="Switch weapon"
          className="touch-none-strict col-span-2 flex w-[98px] flex-col items-center rounded-xl bg-slate-950/86 px-2 py-1.5 backdrop-blur-md active:scale-95 lg:w-[114px]"
          style={{
            boxShadow: `0 0 0 1.5px ${wSpec.color}99, 0 0 14px -6px ${wSpec.glow}`,
          }}
        >
          <div className="flex w-full items-center justify-between gap-1">
            <span
              className="font-display text-xs font-extrabold leading-none tracking-wide"
              style={{ color: wSpec.color }}
            >
              {wSpec.shortName}
            </span>
            <span className="font-mono-num text-[9px] font-bold leading-none text-white">
              {mag}/{reserve}
            </span>
            <Repeat className="h-3 w-3 shrink-0 text-slate-300" />
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${magMax > 0 ? Math.max(0, Math.min(100, (mag / magMax) * 100)) : 0}%`,
                backgroundColor: wSpec.color,
              }}
            />
          </div>
          <span className="font-mono-num mt-0.5 text-[7px] font-semibold leading-none text-slate-400">
            {unlockedWeapons.length} GUNS · SWAP
          </span>
        </button>

        {/* Grenade Button */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onGrenade();
          }}
          aria-label="Throw grenade"
          className={`touch-none-strict relative flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md active:scale-95 lg:h-13 lg:w-13 ${
            grenadeReady
              ? 'bg-rose-500/28 text-rose-200 ring-2 ring-rose-400/80'
              : 'bg-slate-950/82 text-slate-500 ring-1 ring-white/15'
          }`}
        >
          {!grenadeReady && (
            <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="#fb7185"
                strokeWidth="3.5"
                strokeDasharray={circ}
                strokeDashoffset={circ * grenadePct}
              />
            </svg>
          )}
          {grenadeReady ? (
            <Bomb className="h-4 w-4 lg:h-5 lg:w-5" />
          ) : (
            <span className="font-mono-num text-[11px] font-bold text-rose-200">
              {Math.ceil(grenadeCooldown)}
            </span>
          )}
        </button>

        {/* Reload Button */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onReload();
          }}
          aria-label="Reload weapon"
          className="touch-none-strict relative flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/82 text-amber-300 ring-1 ring-amber-400/60 backdrop-blur-md active:scale-95 lg:h-13 lg:w-13"
        >
          {reloading && (
            <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="3.5"
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - reloadProgress)}
              />
            </svg>
          )}
          <RefreshCw className={`h-4 w-4 lg:h-5 lg:w-5 ${reloading ? 'animate-spin' : ''}`} />
        </button>

        {/* Dash Button (spans both columns cleanly as a thumb-friendly pill) */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDash();
          }}
          aria-label="Dash"
          className={`touch-none-strict relative col-span-2 flex h-11 w-[98px] items-center justify-center gap-1.5 overflow-hidden rounded-full backdrop-blur-md active:scale-95 lg:h-12 lg:w-[114px] ${
            dashReady
              ? 'bg-cyan-500/28 text-cyan-200 ring-2 ring-cyan-300/80'
              : 'bg-slate-950/82 text-slate-400 ring-1 ring-white/15'
          }`}
        >
          {!dashReady && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-cyan-500/22 transition-all duration-75"
              style={{ width: `${Math.max(0, Math.min(100, (1 - dashPct) * 100))}%` }}
            />
          )}
          <Wind className="relative z-10 h-4 w-4 lg:h-5 lg:w-5" />
          <span className="font-mono-num relative z-10 text-[10px] font-bold tracking-wider">
            {dashReady ? 'DASH' : `${Math.ceil(dashCooldown)}s`}
          </span>
        </button>
      </div>
    </div>
  );
};
