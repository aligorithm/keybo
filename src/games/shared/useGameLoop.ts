// src/games/shared/useGameLoop.ts
import { useEffect, useRef } from 'react';

/** Clamp a frame delta so a long tab-switch never produces a giant catch-up
 *  step. Pure — exported for unit testing. */
export function clampedDelta(nowMs: number, lastMs: number): number {
  return Math.min(Math.max(nowMs - lastMs, 0), 100);
}

/** requestAnimationFrame loop for the 3D games. `step` receives the clamped
 *  delta in ms; it may change identity freely (kept current in an effect —
 *  not during render — per react-hooks/refs). While `active` is false the
 *  loop is cancelled — RAF also stops firing when the tab is hidden, and
 *  the clamp keeps the first frame back small. */
export function useGameLoop(step: (dtMs: number) => void, active: boolean): void {
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = clampedDelta(now, last);
      last = now;
      if (dt > 0) stepRef.current(dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
