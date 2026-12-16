import { useEffect, useRef, useState } from "react";

/** Follow the shortest route across midnight, with a finite, reversible duration. */
export function interpolateHour(from: number, to: number, progress: number) {
  const distance = ((to - from + 36) % 24) - 12;
  const t = Math.min(1, Math.max(0, progress));
  const eased = t * t * (3 - 2 * t);
  return ((from + distance * eased) % 24 + 24) % 24;
}

/** Keep animated renders in the sky/HUD, away from terrain and object construction. */
export function useTransitionHour(target: number, seconds = 1) {
  const [hour, setHour] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (from === target) return;
    const start = performance.now();
    const duration = reduced ? 0 : seconds * 1000;
    let frame = 0;
    const tick = (now: number) => {
      const progress = duration > 0 ? Math.min(1, (now - start) / duration) : 1;
      current.current = progress === 1 ? target : interpolateHour(from, target, progress);
      setHour(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, seconds]);
  return hour;
}
