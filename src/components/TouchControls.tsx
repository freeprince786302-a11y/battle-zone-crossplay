import React, { useEffect, useRef, useState } from 'react';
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
const FIRE_DRAG_RADIUS = 60;

const SAFE_L = 'env(safe-area-inset-left, 0px)';
const SAFE_R = 'env(safe-area-inset-right, 0px)';
const SAFE_B = 'env(safe-area-inset-bottom, 0px)';

/** Tracks phone rotation so the layout can switch between portrait and landscape. */
function useIsLandscape(): boolean {
  const read = () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight;
  const [landscape, setLandscape] = useState(read);
  useEffect(() => {
    const update = () => setLandscape(read());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return landscape;
}

/**
 * Control layout per orientation.
 *  Portrait : MOVE upper-left, FIRE lower-left, action buttons compact in the bottom-right corner.
 *  Landscape: MOVE bottom-left, FIRE bottom-right (right thumb), action buttons just left of FIRE.
 */
const getLayout = (landscape: boolean) =>
  landscape
    ? {
        fireSize: 80,
        move: {
          left: `calc(28px + ${SAFE_L})`,
          bottom: `calc(24px + ${SAFE_B})`,
          width: 190,
          height: 150,
        } as React.CSSProperties,
        fire: {
          right: `calc(30px + ${SAFE_R})`,
          bottom: `calc(28px + ${SAFE_B})`,
        } as React.CSSProperties,
        cluster: {
          right: `calc(126px + ${SAFE_R})`,
          bottom: `calc(28px + ${SAFE_B})`,
        } as React.CSSProperties,
      }
    : {
        fireSize: 68,
        move: {
          left: `calc(30px + ${SAFE_L})`,
          top: '9%',
          width: 164,
          height: 144,
        } as React.CSSProperties,
        fire: {
          left: 'calc(17% - 34px)',
          top: 'calc(84% - 34px)',
        } as React.CSSProperties,
        cluster: {
          right: `calc(10px + ${SAFE_R})`,
          bottom: `calc(5% + ${SAFE_B})`,
        } as React.CSSProperties,
      };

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
  const landscape = useIsLandscape();
  const layout = getLayout(landscape);

  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const moveOriginRef = useRef<{ x: number; y: number } | null>(null);
  const movePointerId = useRef<number | null>(null);

  const firePointerId = useRef<number | null>(null);
  const fireStartRef = useRef<number>(0);
  const fireCenterRef = useRef<{ x: number; y: number } | null>(null);
  const fireAimingRef = useRef(false);

  const [moveStick, setMoveStick] = useState<{
    active: boolean;
    baseX: number;
    baseY: number;
    knobX: number;
    knobY: number;
  }>({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 });

  const [fireActive, setFireActive] = useState(false);
  const [fireKnob, setFireKnob] = useState({ x: 0, y: 0 });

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

  // --- Movement joystick (floating: appears where the thumb lands inside the zone) ---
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

  // --- FIRE: press & hold = auto-fire, quick tap = single shot, drag = aim + shoot that way ---
  const onFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (firePointerId.current !== null) return;
    firePointerId.current = e.pointerId;
    fireStartRef.current = performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    fireCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    fireAimingRef.current = false;
    setFireActive(true);
    onFireChange(true);
  };

  const onFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId || !fireCenterRef.current) return;
    const { dx, dy, nx, ny, rawDist } = clampVector(
      fireCenterRef.current.x,
      fireCenterRef.current.y,
      e.clientX,
      e.clientY,
      FIRE_DRAG_RADIUS
    );
    if (rawDist > 12) {
      fireAimingRef.current = true;
      setFireKnob({ x: dx * 0.55, y: dy * 0.55 });
      onAimVector(true, nx, ny);
    }
  };

  const onFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    firePointerId.current = null;
    const heldMs = performance.now() - fireStartRef.current;
    const wasAiming = fireAimingRef.current;
    fireAimingRef.current = false;
    fireCenterRef.current = null;
    setFireKnob({ x: 0, y: 0 });
    setFireActive(false);
    onFireChange(false);
    if (wasAiming) onAimVector(false, 0, 0);
    if (heldMs < 150 && !wasAiming) onTapShot();
  };

  const circ = 2 * Math.PI * 24;
  const tap =
    (fn: () => void) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    };

  return (
    <div className="touch-none-strict pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* FIRE button */}
      <button
        type="button"
        data-ui-control="true"
        onPointerDown={onFireDown}
        onPointerMove={onFireMove}
        onPointerUp={onFireUp}
        onPointerCancel={onFireUp}
        aria-label="Fire weapon"
        className="touch-none-strict pointer-events-auto fixed flex flex-col items-center justify-center rounded-full backdrop-blur-md transition-transform active:scale-92"
        style={{
          ...layout.fire,
          width: layout.fireSize,
          height: layout.fireSize,
          transform: `translate3d(${fireKnob.x}px, ${fireKnob.y}px, 0)`,
          backgroundColor: fireActive ? wSpec.color : `${wSpec.color}2e`,
          boxShadow: fireActive
            ? `0 0 0 2.5px #ffffff, 0 0 28px ${wSpec.glow}`
            : `0 0 0 2px ${wSpec.color}cc, 0 8px 24px -8px ${wSpec.glow}`,
        }}
      >
        <Crosshair className="h-5 w-5 text-white drop-shadow" />
        <span className="font-display mt-0.5 text-[11px] font-extrabold leading-none tracking-wider text-white drop-shadow">
          FIRE
        </span>
      </button>

      {/* MOVE joystick zone */}
      <div
        ref={moveZoneRef}
        data-ui-control="true"
        onPointerDown={onMoveStart}
        onPointerMove={onMoveMove}
        onPointerUp={onMoveEnd}
        onPointerCancel={onMoveEnd}
        className="touch-none-strict pointer-events-auto fixed z-10"
        style={layout.move}
      >
        {moveStick.active ? (
          <div
            className="pointer-events-none absolute flex h-[106px] w-[106px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/44 ring-2 ring-cyan-400/60 backdrop-blur-[2px]"
            style={{ left: moveStick.baseX, top: moveStick.baseY }}
          >
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/12" />
            <div
              className="pointer-events-none h-11 w-11 rounded-full bg-cyan-400/88 shadow-[0_0_20px_rgba(34,211,238,0.65)] ring-2 ring-white/85"
              style={{ transform: `translate3d(${moveStick.knobX}px, ${moveStick.knobY}px, 0)` }}
            />
          </div>
        ) : (
          <div className="pointer-events-none absolute left-3 top-1/2 flex h-[104px] w-[104px] -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/32 ring-2 ring-cyan-400/32 backdrop-blur-[2px]">
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
            <div className="pointer-events-none flex h-11 w-11 items-center justify-center rounded-full bg-slate-200/20 ring-2 ring-cyan-300/60">
              <span className="font-mono-num text-[8px] font-bold tracking-wider text-cyan-200/85">
                MOVE
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Compact action cluster: weapon swap, grenade, reload, dash */}
      <div
        className="touch-none-strict pointer-events-auto fixed grid grid-cols-2 items-center justify-items-center gap-1.5"
        style={layout.cluster}
      >
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onSwapWeapon)}
          aria-label="Switch weapon"
          className="touch-none-strict col-span-2 flex w-[92px] flex-col items-center rounded-xl bg-slate-950/70 px-2 py-1.5 backdrop-blur-md active:scale-95"
          style={{ boxShadow: `0 0 0 1.5px ${wSpec.color}99, 0 0 14px -6px ${wSpec.glow}` }}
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

        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onGrenade)}
          aria-label="Throw grenade"
          className={`touch-none-strict relative flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md active:scale-95 ${
            grenadeReady
              ? 'bg-rose-500/28 text-rose-200 ring-2 ring-rose-400/80'
              : 'bg-slate-950/70 text-slate-500 ring-1 ring-white/15'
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
            <Bomb className="h-4 w-4" />
          ) : (
            <span className="font-mono-num text-[11px] font-bold text-rose-200">
              {Math.ceil(grenadeCooldown)}
            </span>
          )}
        </button>

        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onReload)}
          aria-label="Reload weapon"
          className="touch-none-strict relative flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/70 text-amber-300 ring-1 ring-amber-400/60 backdrop-blur-md active:scale-95"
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
          <RefreshCw className={`h-4 w-4 ${reloading ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onDash)}
          aria-label="Dash"
          className={`touch-none-strict relative col-span-2 flex h-10 w-[92px] items-center justify-center gap-1.5 overflow-hidden rounded-full backdrop-blur-md active:scale-95 ${
            dashReady
              ? 'bg-cyan-500/28 text-cyan-200 ring-2 ring-cyan-300/80'
              : 'bg-slate-950/70 text-slate-400 ring-1 ring-white/15'
          }`}
        >
          {!dashReady && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-cyan-500/22 transition-all duration-75"
              style={{ width: `${Math.max(0, Math.min(100, (1 - dashPct) * 100))}%` }}
            />
          )}
          <Wind className="relative z-10 h-4 w-4" />
          <span className="font-mono-num relative z-10 text-[10px] font-bold tracking-wider">
            {dashReady ? 'DASH' : `${Math.ceil(dashCooldown)}s`}
          </span>
        </button>
      </div>
    </div>
  );
};
