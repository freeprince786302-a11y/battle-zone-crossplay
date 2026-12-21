import React, { useRef, useState } from 'react';
import { Bomb, RefreshCw, Repeat, Wind } from 'lucide-react';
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
  onAim: (active: boolean, dx: number, dy: number, firing: boolean) => void;
  onTapShot: () => void;
  onDash: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onSwapWeapon: () => void;
}

const STICK_RADIUS = 44;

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
  onAim,
  onTapShot,
  onDash,
  onReload,
  onGrenade,
  onSwapWeapon,
}) => {
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const moveOriginRef = useRef<{ x: number; y: number } | null>(null);
  const aimRef = useRef<HTMLDivElement | null>(null);
  const movePointerId = useRef<number | null>(null);
  const aimPointerId = useRef<number | null>(null);
  const aimMoved = useRef(false);

  const [moveStick, setMoveStick] = useState<{
    active: boolean;
    baseX: number;
    baseY: number;
    knobX: number;
    knobY: number;
  }>({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false });

  const wSpec = WEAPONS[weapon];
  const dashReady = dashCooldown <= 0.05;
  const dashPct = dashMaxCooldown > 0 ? Math.max(0, Math.min(1, dashCooldown / dashMaxCooldown)) : 0;
  const grenadeReady = grenadeCooldown <= 0.05;
  const grenadePct =
    grenadeMaxCooldown > 0 ? Math.max(0, Math.min(1, grenadeCooldown / grenadeMaxCooldown)) : 0;

  const computeOffsetFromPoint = (
    cx: number,
    cy: number,
    clientX: number,
    clientY: number
  ) => {
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    return { dx, dy, nx: dx / STICK_RADIUS, ny: dy / STICK_RADIUS, dist };
  };

  // Floating/fixed bottom-left movement stick: snaps to touch within thumb zone, rests cleanly at corner
  const onMoveStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== null || !moveZoneRef.current) return;
    movePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = moveZoneRef.current.getBoundingClientRect();
    // Clamp origin inside the zone so the ring never clips off screen
    const pad = 56;
    const localX = Math.max(pad, Math.min(rect.width - pad, e.clientX - rect.left));
    const localY = Math.max(pad, Math.min(rect.height - pad, e.clientY - rect.top));
    const ox = rect.left + localX;
    const oy = rect.top + localY;
    moveOriginRef.current = { x: ox, y: oy };
    setMoveStick({ active: true, baseX: localX, baseY: localY, knobX: 0, knobY: 0 });
    onMove(0, 0);
  };

  const onMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId || !moveOriginRef.current) return;
    const { dx, dy, nx, ny } = computeOffsetFromPoint(
      moveOriginRef.current.x,
      moveOriginRef.current.y,
      e.clientX,
      e.clientY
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

  const onAimStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== null || !aimRef.current) return;
    aimPointerId.current = e.pointerId;
    aimMoved.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = aimRef.current.getBoundingClientRect();
    const { dx, dy, nx, ny, dist } = computeOffsetFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      e.clientX,
      e.clientY
    );
    setAimKnob({ x: dx, y: dy, active: true });
    if (dist > 10) {
      aimMoved.current = true;
      onAim(true, nx, ny, true);
    } else {
      onAim(true, 0, 0, true);
    }
  };

  const onAimMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId || !aimRef.current) return;
    const rect = aimRef.current.getBoundingClientRect();
    const { dx, dy, nx, ny, dist } = computeOffsetFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      e.clientX,
      e.clientY
    );
    setAimKnob({ x: dx, y: dy, active: true });
    if (dist > 10) aimMoved.current = true;
    onAim(true, nx, ny, true);
  };

  const onAimEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return;
    aimPointerId.current = null;
    if (!aimMoved.current) {
      onTapShot();
    }
    setAimKnob({ x: 0, y: 0, active: false });
    onAim(false, 0, 0, false);
  };

  const circ = 2 * Math.PI * 24;

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Left Side: Floating/Fixed Movement Joystick Thumb Zone */}
      <div
        ref={moveZoneRef}
        data-ui-control="true"
        onPointerDown={onMoveStart}
        onPointerMove={onMoveMove}
        onPointerUp={onMoveEnd}
        onPointerCancel={onMoveEnd}
        className="touch-none-strict pointer-events-auto fixed bottom-0 left-0 h-[56vh] max-h-[250px] w-[36vw] max-w-[290px] pl-safe pb-safe"
      >
        {moveStick.active ? (
          <div
            className="pointer-events-none absolute flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/42 ring-2 ring-cyan-400/50 backdrop-blur-[2px]"
            style={{ left: moveStick.baseX, top: moveStick.baseY }}
          >
            <div className="pointer-events-none absolute inset-3.5 rounded-full border border-white/12" />
            <div
              className="pointer-events-none h-12 w-12 rounded-full bg-cyan-400/85 shadow-[0_0_22px_rgba(34,211,238,0.65)] ring-2 ring-white/85"
              style={{
                transform: `translate3d(${moveStick.knobX}px, ${moveStick.knobY}px, 0)`,
              }}
            />
          </div>
        ) : (
          <div
            className="pointer-events-none absolute bottom-3 left-4 flex h-28 w-28 items-center justify-center rounded-full bg-slate-950/32 ring-2 ring-cyan-400/28 backdrop-blur-[2px] lg:bottom-5 lg:left-6 lg:h-32 lg:w-32"
            style={{
              marginLeft: 'env(safe-area-inset-left)',
              marginBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            <div className="pointer-events-none absolute inset-3.5 rounded-full border border-white/10" />
            <div className="pointer-events-none h-12 w-12 rounded-full bg-slate-200/22 ring-2 ring-cyan-300/55 lg:h-14 lg:w-14" />
          </div>
        )}
      </div>

      {/* Right Side: Ergonomic Two-Thumb Aim/Fire Stick + Radial Quick-Action Arc */}
      <div
        className="pointer-events-none fixed bottom-2.5 right-3 h-[216px] w-[240px] lg:bottom-5 lg:right-6 lg:h-[244px] lg:w-[270px]"
        style={{
          marginRight: 'env(safe-area-inset-right)',
          marginBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {/* Weapon Switch Button — top of the ergonomic arc */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSwapWeapon();
          }}
          aria-label="Switch weapon"
          className="touch-none-strict pointer-events-auto absolute right-[12px] top-[0px] flex h-11 min-w-[106px] items-center justify-between gap-2 rounded-xl bg-slate-950/84 px-2.5 text-left backdrop-blur-md active:scale-95 lg:right-[16px] lg:top-[4px] lg:h-12 lg:min-w-[116px]"
          style={{
            boxShadow: `0 0 0 1.5px ${wSpec.color}99, 0 0 16px -6px ${wSpec.glow}`,
          }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span
                className="font-display text-xs font-extrabold leading-none tracking-wide"
                style={{ color: wSpec.color }}
              >
                {wSpec.shortName}
              </span>
              <span className="font-mono-num text-[9px] text-slate-400">
                {unlockedWeapons.length}W
              </span>
            </div>
            <div className="font-mono-num mt-0.5 text-[11px] font-bold leading-none text-white">
              {mag}/{reserve}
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
          </div>
          <Repeat className="h-3.5 w-3.5 shrink-0 text-slate-300" />
        </button>

        {/* Grenade Button — upper-left of the arc */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onGrenade();
          }}
          aria-label="Throw grenade"
          className={`touch-none-strict pointer-events-auto absolute right-[132px] top-[34px] flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md active:scale-95 lg:right-[148px] lg:top-[38px] lg:h-13 lg:w-13 ${
            grenadeReady
              ? 'bg-rose-500/28 text-rose-200 ring-2 ring-rose-400/80'
              : 'bg-slate-950/80 text-slate-500 ring-1 ring-white/15'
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
            <Bomb className="h-5 w-5" />
          ) : (
            <span className="font-mono-num text-xs font-bold text-rose-200">
              {Math.ceil(grenadeCooldown)}
            </span>
          )}
        </button>

        {/* Reload Button — mid-left of the arc */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onReload();
          }}
          aria-label="Reload weapon"
          className="touch-none-strict pointer-events-auto absolute bottom-[78px] right-[162px] flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/80 text-amber-300 ring-1 ring-amber-400/55 backdrop-blur-md active:scale-95 lg:bottom-[86px] lg:right-[184px] lg:h-12 lg:w-12"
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

        {/* Dash Button — bottom-left thumb pivot of the arc */}
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDash();
          }}
          aria-label="Dash"
          className={`touch-none-strict pointer-events-auto absolute bottom-[14px] right-[148px] flex h-13 w-13 items-center justify-center rounded-full backdrop-blur-md active:scale-95 lg:bottom-[16px] lg:right-[166px] lg:h-14 lg:w-14 ${
            dashReady
              ? 'bg-cyan-500/28 text-cyan-200 ring-2 ring-cyan-300/80'
              : 'bg-slate-950/80 text-slate-500 ring-1 ring-white/15'
          }`}
        >
          {!dashReady && (
            <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="3.5"
                strokeDasharray={circ}
                strokeDashoffset={circ * dashPct}
              />
            </svg>
          )}
          <Wind className="h-5 w-5 lg:h-6 lg:w-6" />
        </button>

        {/* Primary Right Aim & Fire Joystick */}
        <div
          ref={aimRef}
          data-ui-control="true"
          onPointerDown={onAimStart}
          onPointerMove={onAimMove}
          onPointerUp={onAimEnd}
          onPointerCancel={onAimEnd}
          className="touch-none-strict pointer-events-auto absolute bottom-[8px] right-[6px] flex h-[122px] w-[122px] items-center justify-center rounded-full bg-slate-950/42 backdrop-blur-[2px] lg:bottom-[10px] lg:right-[8px] lg:h-[136px] lg:w-[136px]"
          style={{
            boxShadow: aimKnob.active ? `0 0 0 2.5px ${wSpec.color}` : `0 0 0 2px ${wSpec.color}70`,
          }}
        >
          <div className="pointer-events-none absolute inset-3.5 rounded-full border border-white/10" />
          <div
            className="pointer-events-none flex h-14 w-14 items-center justify-center rounded-full transition-colors lg:h-15 lg:w-15"
            style={{
              transform: `translate3d(${aimKnob.x}px, ${aimKnob.y}px, 0)`,
              backgroundColor: aimKnob.active ? wSpec.color : `${wSpec.color}38`,
              boxShadow: aimKnob.active
                ? `0 0 0 2px #ffffff, 0 0 26px ${wSpec.glow}`
                : `0 0 0 2px ${wSpec.color}`,
            }}
          >
            <span className="font-display text-xs font-extrabold tracking-wider text-white drop-shadow">
              FIRE
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
