"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Counts toward `value` continuously (§9.6, import counters). Display only: integers here are
 * counts, not money. Jumps straight to the value under prefers-reduced-motion.
 */
export function CountUp({ value, format = (n) => n.toLocaleString("en-GB"), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    const dur = 700;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = a + (value - a) * eased;
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={`num ${className ?? ""}`}>{format(shown)}</span>;
}
