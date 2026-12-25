import React, { useEffect, useRef, useState } from 'react';
import { Bomb, Crosshair, RefreshCw, Repeat, Sparkles, Wind, Zap } from 'lucide-react';
import { HEROES, WEAPONS } from '../game/constants';
import { haptic } from '../game/haptics';
import { HeroId, WeaponId } from '../game/types';
import { getLogicalRect, toLogical } from '../game/viewport';

interface TouchControlsProps {
  rotated?: boolean;
  heroId: HeroId;
  weapon: WeaponId;
  unlockedWeapons: WeaponId[];
  mag: number;
  magMax: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  ultCharge: number;
  grenadeCooldown: number;
  grenadeMaxCooldown: number;
  onMove: (dx: number, dy: number) => void;
  onAimVector: (active: boolean, dx: number, dy: number) => void;
  onFireChange: (firing: boolean) => void;
  onTapShot: () => void;
  onDash: () => void;
  onAbility: () => void;
  onUlt: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onSwapWeapon: () => void;
}

const STICK_RADIUS = 42;
const STICK_DEAD_ZONE = 0.1;
const FIRE_DRAG_RADIUS = 60;

const SAFE_L = 'var(--safe-left, 0px)';
const SAFE_R = 'var(--safe-right, 0px)';
const SAFE_B = 'var(--safe-bottom, 0px)';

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

const TouchControlsInner: React.FC<TouchControlsProps> = ({
  rotated = false,
  heroId,
  weapon,
  unlockedWeapons,
  mag,
  magMax,
  reserve,
  reloading,
  reloadProgress,
  dashCooldown,
  dashMaxCooldown,
  abilityCooldown,
  abilityMaxCooldown,
  ultCharge,
  grenadeCooldown,
  grenadeMaxCooldown,
  onMove,
  onAimVector,
  onFireChange,
  onTapShot,
  onDash,
  onAbility,
  onUlt,
  onReload,
  onGrenade,
  onSwapWeapon,
}) => {
  // Logical screen is always landscape when auto-rotated or natively landscape.
  const layout = getLayout(true);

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
  const [fireAim, setFireAim] = useState<{ active: boolean; angleDeg: number; dist: number }>({
    active: false,
    angleDeg: 0,
    dist: 0,
  });

  const onMoveRef = useRef(onMove);
  const onFireChangeRef = useRef(onFireChange);
  const onAimVectorRef = useRef(onAimVector);
  onMoveRef.current = onMove;
  onFireChangeRef.current = onFireChange;
  onAimVectorRef.current = onAimVector;

  useEffect(() => {
    const resetAllControls = () => {
      movePointerId.current = null;
      moveOriginRef.current = null;
      setMoveStick({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 });
      onMoveRef.current(0, 0);

      firePointerId.current = null;
      fireAimingRef.current = false;
      fireCenterRef.current = null;
      setFireKnob({ x: 0, y: 0 });
      setFireAim({ active: false, angleDeg: 0, dist: 0 });
      setFireActive(false);
      onFireChangeRef.current(false);
      onAimVectorRef.current(false, 0, 0);
    };

    const onVisibilityChange = () => {
      if (document.hidden) resetAllControls();
    };
    const onBlur = () => resetAllControls();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const wSpec = WEAPONS[weapon];
  const ammoRatio = magMax > 0 ? Math.max(0, Math.min(1, mag / magMax)) : 0;
  const ringRatio = reloading ? Math.max(0, Math.min(1, reloadProgress)) : ammoRatio;
  const ringColor = reloading ? '#fbbf24' : ammoRatio <= 0.25 ? '#f87171' : wSpec.color;
  const fireLabel = reloading ? 'RELOAD' : mag <= 0 ? 'EMPTY' : 'FIRE';
  const ammoCirc = 2 * Math.PI * 47;
  const dashReady = dashCooldown <= 0.05;
  const dashPct = dashMaxCooldown > 0 ? Math.max(0, Math.min(1, dashCooldown / dashMaxCooldown)) : 0;
  const abilityReady = abilityCooldown <= 0.05;
  const abilityPct =
    abilityMaxCooldown > 0 ? Math.max(0, Math.min(1, abilityCooldown / abilityMaxCooldown)) : 0;
  const ultReady = ultCharge >= 100;
  const ultPct = Math.max(0, Math.min(1, ultCharge / 100));
  const heroColor = HEROES[heroId]?.color ?? '#22d3ee';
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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic or unsupported pointer capture
    }
    const rect = getLogicalRect(moveZoneRef.current, rotated);
    const p = toLogical(e.clientX, e.clientY, rotated);
    const pad = 48;
    const localX = Math.max(pad, Math.min(rect.width - pad, p.x - rect.left));
    const localY = Math.max(pad, Math.min(rect.height - pad, p.y - rect.top));
    moveOriginRef.current = { x: rect.left + localX, y: rect.top + localY };
    setMoveStick({ active: true, baseX: localX, baseY: localY, knobX: 0, knobY: 0 });
    onMove(0, 0);
  };

  const onMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId || !moveOriginRef.current) return;
    const p = toLogical(e.clientX, e.clientY, rotated);
    const { dx, dy, nx, ny } = clampVector(
      moveOriginRef.current.x,
      moveOriginRef.current.y,
      p.x,
      p.y,
      STICK_RADIUS
    );
    setMoveStick((prev) => ({ ...prev, knobX: dx, knobY: dy }));
    const stickMag = Math.hypot(nx, ny);
    if (stickMag < STICK_DEAD_ZONE) {
      onMove(0, 0);
    } else {
      const k = (stickMag - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE) / stickMag;
      onMove(nx * k, ny * k);
    }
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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic or unsupported pointer capture
    }
    const rect = e.currentTarget.getBoundingClientRect();
    fireCenterRef.current = toLogical(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      rotated
    );
    fireAimingRef.current = false;
    setFireAim({ active: false, angleDeg: 0, dist: 0 });
    setFireActive(true);
    haptic(8);
    onFireChange(true);
  };

  const onFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId || !fireCenterRef.current) return;
    const p = toLogical(e.clientX, e.clientY, rotated);
    const { dx, dy, nx, ny, rawDist } = clampVector(
      fireCenterRef.current.x,
      fireCenterRef.current.y,
      p.x,
      p.y,
      FIRE_DRAG_RADIUS
    );
    if (rawDist > 12) {
      fireAimingRef.current = true;
      setFireKnob({ x: dx * 0.55, y: dy * 0.55 });
      setFireAim({
        active: true,
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
        dist: Math.min(rawDist, FIRE_DRAG_RADIUS),
      });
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
    setFireAim({ active: false, angleDeg: 0, dist: 0 });
    setFireActive(false);
    onFireChange(false);
    if (wasAiming) onAimVector(false, 0, 0);
    if (heldMs < 150 && !wasAiming) onTapShot();
  };

  const circ = 2 * Math.PI * 24;
  const tap =
    (fn: () => void, hapticPattern?: number | number[]) =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (hapticPattern !== undefined) haptic(hapticPattern);
      fn();
    };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="touch-none-strict pointer-events-none fixed inset-0 z-20 select-none overflow-hidden"
    >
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
        {/* Ammo / Reload progress ring */}
        <svg
          className="pointer-events-none absolute -rotate-90"
          style={{ inset: -5 }}
          viewBox="0 0 100 100"
        >
          <circle
            cx="50"
            cy="50"
            r="47"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="4"
          />
          <circle
            cx="50"
            cy="50"
            r="47"
            fill="none"
            stroke={ringColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={ammoCirc}
            strokeDashoffset={ammoCirc * (1 - ringRatio)}
            style={{ transition: 'stroke-dashoffset 90ms linear' }}
          />
        </svg>

        {/* Glowing aim direction line while dragging FIRE */}
        {fireAim.active && (
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[3px] origin-left rounded-full"
            style={{
              width: `${Math.max(36, fireAim.dist * 0.9)}px`,
              backgroundColor: wSpec.color,
              boxShadow: `0 0 10px ${wSpec.glow}, 0 0 4px ${wSpec.color}`,
              transform: `translateY(-50%) rotate(${fireAim.angleDeg}deg) translateX(${layout.fireSize / 2 + 8}px)`,
            }}
          />
        )}

        <Crosshair className="h-5 w-5 text-white drop-shadow" />
        <span className="font-display mt-0.5 text-[11px] font-extrabold leading-none tracking-wider text-white drop-shadow">
          {fireLabel}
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

      {/* Compact action cluster: ability, ult, weapon swap, grenade, reload, dash */}
      <div
        className="touch-none-strict pointer-events-auto fixed grid grid-cols-2 items-center justify-items-center gap-1.5"
        style={layout.cluster}
      >
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onAbility, 14)}
          aria-label="Hero ability"
          className={`touch-none-strict relative flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md active:scale-95 ${
            abilityReady
              ? 'bg-slate-900/80 text-white'
              : 'bg-slate-950/70 text-slate-500 ring-1 ring-white/15'
          }`}
          style={
            abilityReady
              ? { boxShadow: `0 0 0 2px ${heroColor}, 0 0 14px -4px ${heroColor}` }
              : undefined
          }
        >
          {!abilityReady && (
            <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke={heroColor}
                strokeWidth="3.5"
                strokeDasharray={circ}
                strokeDashoffset={circ * abilityPct}
              />
            </svg>
          )}
          {abilityReady ? (
            <div className="flex flex-col items-center leading-none">
              <Zap className="h-3.5 w-3.5" style={{ color: heroColor }} />
              <span className="font-mono-num text-[7px] font-extrabold text-white">ABL</span>
            </div>
          ) : (
            <span className="font-mono-num text-[11px] font-bold" style={{ color: heroColor }}>
              {Math.ceil(abilityCooldown)}
            </span>
          )}
        </button>

        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onUlt, [16, 24, 16])}
          aria-label="Hero ultimate"
          className={`touch-none-strict relative flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md active:scale-95 ${
            ultReady
              ? 'bg-amber-400/35 text-amber-100 ring-2 ring-amber-300 shadow-[0_0_18px_rgba(250,204,21,0.75)]'
              : 'bg-slate-950/70 text-slate-400 ring-1 ring-white/15'
          }`}
        >
          {!ultReady && (
            <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="#facc15"
                strokeWidth="3.5"
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - ultPct)}
              />
            </svg>
          )}
          {ultReady ? (
            <div className="flex flex-col items-center leading-none">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              <span className="font-mono-num text-[7px] font-extrabold text-white">ULT</span>
            </div>
          ) : (
            <span className="font-mono-num text-[9px] font-bold text-amber-300">
              {Math.floor(ultCharge)}%
            </span>
          )}
        </button>
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={tap(onSwapWeapon, unlockedWeapons.length > 1 ? 8 : undefined)}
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
          onPointerDown={tap(onGrenade, [14, 30, 14])}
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
          onPointerDown={tap(onReload, 10)}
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
          onPointerDown={tap(onDash, 18)}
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

export const TouchControls = React.memo(TouchControlsInner);
