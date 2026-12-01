import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

/** Top-left corner as a fraction of the screen, so a moved piece stays put across window sizes. */
export interface Spot { x: number; y: number }
export type Movable = 'today' | 'later' | 'add';
export type Spots = Partial<Record<Movable, Spot>>;

const KEY = 'blackwater:layout';

const read = (): Spots => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return typeof v === 'object' && v ? v : {};
  } catch {
    return {};
  }
};

/** Where the user has moved the trays and the add button. Remembered per browser. */
export function useLayout() {
  const [spots, setSpots] = useState<Spots>(read);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(spots)); } catch { /* not critical */ }
  }, [spots]);
  return {
    spots,
    move: (key: Movable, spot: Spot) => setSpots((s) => ({ ...s, [key]: spot })),
    reset: () => setSpots({}),
  };
}

/** Inline position for a moved piece; unmoved pieces keep their CSS default. */
export const spotStyle = (spot?: Spot): CSSProperties | undefined =>
  spot && { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, right: 'auto', bottom: 'auto' };

/**
 * Drags `el` with the pointer, reporting its new spot (kept fully on screen).
 * Nothing moves until the pointer travels a few pixels, so a plain click stays a click;
 * `onEnd` says whether it was a drag.
 */
export function startDrag(
  e: ReactPointerEvent,
  el: HTMLElement,
  onMove: (spot: Spot) => void,
  onEnd?: (dragged: boolean) => void,
) {
  if (e.button !== 0) return;
  const r = el.getBoundingClientRect();
  const offX = e.clientX - r.left, offY = e.clientY - r.top;
  const startX = e.clientX, startY = e.clientY;
  let dragged = false;

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    if (!dragged && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
    dragged = true;
    const w = window.innerWidth, h = window.innerHeight;
    const left = Math.min(w - r.width, Math.max(0, ev.clientX - offX));
    const top = Math.min(h - r.height, Math.max(0, ev.clientY - offY));
    onMove({ x: left / w, y: top / h });
  };
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    onEnd?.(dragged);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}
