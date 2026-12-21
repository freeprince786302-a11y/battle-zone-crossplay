import { useEffect, useState } from 'react';

export interface LogicalPoint {
  x: number;
  y: number;
}

export interface LogicalRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LogicalViewport {
  width: number;
  height: number;
  rotated: boolean;
}

/** Returns true when the physical viewport is in portrait orientation. */
export function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

/** Returns the logical viewport dimensions (swapped when auto-rotated 90° CW). */
export function getLogicalViewport(): LogicalViewport {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, rotated: false };
  }
  const rotated = isPortraitViewport();
  return rotated
    ? { width: window.innerHeight, height: window.innerWidth, rotated: true }
    : { width: window.innerWidth, height: window.innerHeight, rotated: false };
}

/**
 * Converts physical pointer coordinates (clientX, clientY) into the logical
 * coordinate space of the root wrapper rotated 90° clockwise with:
 *   transform-origin: top left; transform: translateX(100dvw) rotate(90deg);
 */
export function toLogical(
  clientX: number,
  clientY: number,
  rotated: boolean = isPortraitViewport()
): LogicalPoint {
  if (!rotated || typeof window === 'undefined') {
    return { x: clientX, y: clientY };
  }
  return { x: clientY, y: window.innerWidth - clientX };
}

/** Converts an element's physical bounding rect into rotated logical coordinates. */
export function getLogicalRect(
  el: Element,
  rotated: boolean = isPortraitViewport()
): LogicalRect {
  const rect = el.getBoundingClientRect();
  if (!rotated || typeof window === 'undefined') {
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }
  return {
    left: rect.top,
    top: window.innerWidth - rect.right,
    width: rect.height,
    height: rect.width,
  };
}

/** React hook that stays true whenever the physical viewport is portrait. */
export function useIsPortrait(): boolean {
  const [portrait, setPortrait] = useState<boolean>(isPortraitViewport);

  useEffect(() => {
    let settleTimer: number | undefined;
    const update = () => {
      setPortrait(isPortraitViewport());
    };
    const onOrientationChange = () => {
      update();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(update, 120);
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', onOrientationChange);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientationChange);
      vv?.removeEventListener('resize', update);
    };
  }, []);

  return portrait;
}
