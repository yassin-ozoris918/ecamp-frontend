import { useEffect, useRef, useState } from 'react';

/**
 * Counts from the last shown value up (or down) to `target` with an ease-out, for stat numbers.
 * Jumps straight to the target when the student asked for reduced motion.
 */
export function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  const shown = useRef(0);

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !Number.isFinite(target)) {
      from.current = shown.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = Math.round(begin + (target - begin) * eased);
      shown.current = next;
      setValue(next);
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      from.current = shown.current;
    };
  }, [target, duration]);

  return value;
}
