"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { currencySymbol, dayMonth, gbp } from "@/lib/format";

/*
 * Dot language: data drawn as dots on a faint dot grid.
 * Unlit dots are the texture, lit dots are the value. Display-only: inputs are
 * converted to numbers for plotting, and every figure shown as text stays decimal.
 */

type Tone = "gain" | "loss" | "warn" | "accent" | "ink";
const FILL: Record<Tone, string> = {
  gain: "var(--gain)",
  loss: "var(--loss)",
  warn: "var(--warn)",
  accent: "var(--accent)",
  ink: "var(--text)",
};
const UNLIT = "var(--dot-unlit)";

/** A run of square-packed dots, lit left to right. Like a progress meter made of cells. */
export function DotMeter({
  segments,
  total,
  rows = 2,
  size = 5,
  gap = 2.5,
  className,
  label,
}: {
  segments: { value: number; tone: Tone }[];
  total: number;
  rows?: number;
  size?: number;
  gap?: number;
  className?: string;
  label?: string;
}) {
  const cols = Math.ceil(total / rows);
  const step = size + gap;
  // Fill column by column so the meter reads left to right.
  const tones: (Tone | null)[] = [];
  for (const s of segments) for (let i = 0; i < s.value && tones.length < total; i++) tones.push(s.tone);
  while (tones.length < total) tones.push(null);
  return (
    <svg width={cols * step - gap} height={rows * step - gap} className={cx("block shrink-0", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {tones.map((t, i) => {
        const c = Math.floor(i / rows);
        const r = i % rows;
        return <rect key={i} x={c * step} y={r * step} width={size} height={size} rx={size / 2} fill={t ? FILL[t] : UNLIT} />;
      })}
    </svg>
  );
}

/** A single-row bar of round dots for a magnitude against the largest in a list. */
export function DotBar({ ratio, tone, count = 14, size = 4, gap = 3, className }: { ratio: number; tone: Tone; count?: number; size?: number; gap?: number; className?: string }) {
  const lit = ratio > 0 ? Math.max(1, Math.round(Math.min(1, ratio) * count)) : 0;
  const step = size + gap;
  return (
    <svg width={count * step - gap} height={size} className={cx("block shrink-0", className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={i * step + size / 2} cy={size / 2} r={size / 2} fill={i < lit ? FILL[tone] : UNLIT} />
      ))}
    </svg>
  );
}

/**
 * Concentric dotted rings with a glowing centre. The outer ring is lit by `value` (0–1);
 * inner rings are texture.
 */
export function DotRing({ value, size = 148, tone = "accent", className, label }: { value: number; size?: number; tone?: Tone; className?: string; label?: string }) {
  const c = size / 2;
  const rings = [
    { r: c - 4, n: 48, dot: 2.1, lit: true },
    { r: c - 22, n: 36, dot: 1.7, lit: false },
    { r: c - 38, n: 26, dot: 1.4, lit: false },
    { r: c - 52, n: 16, dot: 1.2, lit: false },
  ].filter((g) => g.r > 6);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={cx("block shrink-0", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id="dotring-glow">
          <stop offset="0%" stopColor={FILL[tone]} stopOpacity="0.9" />
          <stop offset="45%" stopColor={FILL[tone]} stopOpacity="0.35" />
          <stop offset="100%" stopColor={FILL[tone]} stopOpacity="0" />
        </radialGradient>
      </defs>
      {rings.map((g, gi) => {
        const litCount = g.lit ? Math.round(Math.max(0, Math.min(1, value)) * g.n) : 0;
        return Array.from({ length: g.n }, (_, i) => {
          const a = -Math.PI / 2 + (i / g.n) * Math.PI * 2;
          return <circle key={`${gi}-${i}`} cx={(c + g.r * Math.cos(a)).toFixed(2)} cy={(c + g.r * Math.sin(a)).toFixed(2)} r={g.dot} fill={i < litCount ? FILL[tone] : UNLIT} />;
        });
      })}
      <circle cx={c} cy={c} r={14} fill="url(#dotring-glow)" />
      <circle cx={c} cy={c} r={3} fill={FILL[tone]} />
    </svg>
  );
}

/** Morse-style rule of dashes and dots: a quiet divider. Deterministic from `seed`. */
export function MorseRule({ seed = "writeoff", className }: { seed?: string; className?: string }) {
  const marks = useMemo(() => {
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const out: number[] = [];
    for (let i = 0; i < 18; i++) {
      h = (h * 1103515245 + 12345) >>> 0;
      out.push([1, 1, 3, 1, 6, 2][h % 6]!);
    }
    return out;
  }, [seed]);
  let x = 0;
  return (
    <svg height={5} width={marks.reduce((s, m) => s + m * 5 + 4, 0)} className={cx("block", className)} aria-hidden>
      {marks.map((m, i) => {
        const w = m * 5;
        const el = <rect key={i} x={x} y={0} width={w} height={5} rx={2.5} fill={UNLIT} />;
        x += w + 4;
        return el;
      })}
    </svg>
  );
}

/**
 * Cumulative PnL as columns of dots, one column per day (bucketed when there are many days).
 * Lit dots run from the zero row to the value: green above, red below.
 */
export function DotColumnChart({ series, rows = 19, height = 240 }: { series: { day: string; cumulative: string }[]; rows?: number; height?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wider axis for multi-character currency symbols (e.g. "−CA$1,052" vs "−£1,052"); 10px mono ≈ 7px a character.
  const axisW = 52 + 7 * Math.max(0, currencySymbol().length - 1);
  const plotW = Math.max(0, width - axisW);
  const plotH = height - 22;
  const dot = Math.max(5, Math.min(9, plotH / rows));
  const maxCols = Math.max(1, Math.floor(plotW / Math.max(dot * 1.25, 7)));

  // A dense, evenly spaced grid: one column per slice of time, each showing the running
  // total at the end of its slice (carried forward over days with no sales).
  const cols = useMemo(() => {
    const pts = series.map((p) => ({ t: Date.parse(p.day + "T00:00:00Z"), day: p.day, v: Number(p.cumulative), raw: p.cumulative }));
    if (pts.length === 0) return [];
    const t0 = pts[0]!.t;
    const t1 = pts[pts.length - 1]!.t;
    const n = Math.max(2, Math.min(maxCols, 160));
    const out: { day: string; v: number; raw: string }[] = [];
    let j = 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + ((t1 - t0) * i) / (n - 1);
      while (j + 1 < pts.length && pts[j + 1]!.t <= t + 1) j++;
      const p = pts[j]!;
      out.push({ day: new Date(t).toISOString().slice(0, 10), v: p.v, raw: p.raw });
    }
    return out;
  }, [series, maxCols]);

  const maxPos = Math.max(0, ...cols.map((c) => c.v));
  const maxNeg = Math.max(0, ...cols.map((c) => -c.v));
  const span = maxPos + maxNeg || 1;
  const usable = rows - 1; // one row is the zero line
  let up = Math.round((usable * maxPos) / span);
  let down = usable - up;
  if (maxPos > 0 && up === 0) { up = 1; down--; }
  if (maxNeg > 0 && down === 0) { down = 1; up--; }
  const unitUp = up ? maxPos / up : 1;
  const unitDown = down ? maxNeg / down : 1;
  const stepY = plotH / rows;
  const stepX = cols.length ? plotW / cols.length : 0;
  const r = Math.min(stepX, stepY) * 0.32;
  const zeroY = (up + 0.5) * stepY;

  const active = hover ?? cols.length - 1;
  const cur = cols[active];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-2">
        <span className="label-micro">{cur ? dayMonth(cur.day) : ""}</span>
        <span className={cx("num font-mono text-[13px]", cur && cur.v < 0 ? "text-loss" : "text-gain")}>{cur ? gbp(cur.raw, { signed: true }) : ""}</span>
      </div>
      <div ref={wrap} style={{ height }} className="relative" onMouseLeave={() => setHover(null)} aria-hidden>
        {width > 0 ? (
          <svg width={width} height={height} className="block">
            {/* Axis labels */}
            {up > 1 ? <text x={axisW - 10} y={stepY * 0.5 + 4} textAnchor="end" className="fill-faint font-mono text-[10px]">{gbp(String(maxPos), { dp: 0 })}</text> : null}
            <text x={axisW - 10} y={zeroY + 4} textAnchor="end" className="fill-faint font-mono text-[10px]">{currencySymbol()}0</text>
            {down > 1 ? <text x={axisW - 10} y={(rows - 0.5) * stepY + 4} textAnchor="end" className="fill-faint font-mono text-[10px]">{gbp(String(-maxNeg), { dp: 0 })}</text> : null}
            <g transform={`translate(${axisW},0)`}>
              {cols.map((c, ci) => {
                const cx0 = (ci + 0.5) * stepX;
                const litUp = c.v > 0 ? Math.max(1, Math.round(c.v / unitUp)) : 0;
                const litDown = c.v < 0 ? Math.max(1, Math.round(-c.v / unitDown)) : 0;
                const dim = hover !== null && hover !== ci;
                return (
                  <g key={ci} opacity={dim ? 0.45 : 1}>
                    {Array.from({ length: rows }, (_, ri) => {
                      const rowFromZero = up - ri; // >0 above zero, 0 = zero row, <0 below
                      let fill = UNLIT;
                      if (rowFromZero === 0) fill = "var(--dot-zero)";
                      else if (rowFromZero > 0 && rowFromZero <= litUp) fill = "var(--gain)";
                      else if (rowFromZero < 0 && -rowFromZero <= litDown) fill = "var(--loss)";
                      return <circle key={ri} cx={cx0} cy={(ri + 0.5) * stepY} r={r} fill={fill} />;
                    })}
                    <rect x={ci * stepX} y={0} width={stepX} height={plotH} fill="transparent" onMouseEnter={() => setHover(ci)} />
                  </g>
                );
              })}
            </g>
            {cols.length ? (
              <>
                <text x={axisW + stepX / 2} y={height - 4} className="fill-faint font-mono text-[10px]">{dayMonth(cols[0]!.day).toUpperCase()}</text>
                <text x={width - 2} y={height - 4} textAnchor="end" className="fill-faint font-mono text-[10px]">{dayMonth(cols[cols.length - 1]!.day).toUpperCase()}</text>
              </>
            ) : null}
          </svg>
        ) : null}
      </div>
      <table className="sr-only">
        <caption>Cumulative realised profit and loss by day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Cumulative</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.day}>
              <td>{dayMonth(p.day)}</td>
              <td>{gbp(p.cumulative, { signed: true })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Dithered pixel field (LocalCan's pixel mound): square pixels whose density rises toward
 * the bottom, peaking under `peak` (0–1 across). Deterministic, pure decoration.
 */
export function PixelField({ cols = 150, rows = 56, cell = 4, peak = 0.9, seed = 7, color = "var(--accent)", className }: { cols?: number; rows?: number; cell?: number; peak?: number; seed?: number; color?: string; className?: string }) {
  const rects = useMemo(() => {
    let h = seed >>> 0;
    const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
    const out: [number, number][] = [];
    for (let x = 0; x < cols; x++) {
      const dx = (x / cols - peak) / 0.3;
      const height = Math.max(0, 1 - dx * dx) * rows * 0.36; // a low, soft mound
      for (let y = 0; y < rows; y++) {
        const fromBottom = rows - y;
        // Wide dithered edge: sparse speckle above the mound, solid only near its base.
        const d = (height - fromBottom) / (rows * 0.2) + 0.1;
        if (rnd() < Math.max(0, Math.min(1, d))) out.push([x, y]);
      }
    }
    return out;
  }, [cols, rows, peak, seed]);
  return (
    <svg viewBox={`0 0 ${cols * cell} ${rows * cell}`} preserveAspectRatio="xMidYMax slice" className={cx("block", className)} style={{ imageRendering: "pixelated" }} shapeRendering="crispEdges" aria-hidden>
      {rects.map(([x, y], i) => (
        <rect key={i} x={x * cell} y={y * cell} width={cell + 0.4} height={cell + 0.4} fill={color} />
      ))}
    </svg>
  );
}
