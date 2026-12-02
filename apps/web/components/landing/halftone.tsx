"use client";
import { useEffect, useRef } from "react";

/**
 * Small animated dot/line patterns on canvas ("data halftone"). Tiny marks, several styles.
 * Animates only while on screen; draws one still frame under prefers-reduced-motion.
 */
export type HalftoneVariant = "radial" | "lines" | "orbits" | "bars";

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, color: string) => void;

const TAU = Math.PI * 2;

const DRAW: Record<HalftoneVariant, Draw> = {
  // Radial halftone: dot size follows a wave travelling out from the centre.
  radial(ctx, w, h, t, color) {
    const step = 6.5, cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 2;
    ctx.fillStyle = color;
    for (let y = step / 2; y < h; y += step)
      for (let x = step / 2; x < w; x += step) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > R) continue;
        const wave = 0.5 + 0.5 * Math.sin(d / 8 - t * 2.4);
        const fall = Math.pow(1 - d / R, 0.55);
        const r = 0.35 + 2.3 * wave * fall;
        ctx.globalAlpha = 0.3 + 0.7 * wave * fall;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
  },
  // Scan lines: short dashes whose presence and length follow drifting interference.
  lines(ctx, w, h, t, color) {
    const row = 5.5, cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2;
    ctx.fillStyle = color;
    for (let y = row / 2, i = 0; y < h; y += row, i++)
      for (let x = 0; x < w; x += 4) {
        const v = Math.sin(x * 0.045 + t * 1.4 + i * 0.55) * Math.sin(x * 0.012 - t * 0.7 + i * 0.23) + 0.15 * Math.sin(i * 1.7 + t * 3);
        if (v < 0.12) continue;
        const fade = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / R);
        if (fade <= 0) continue;
        ctx.globalAlpha = Math.min(1, v * 1.8) * Math.sqrt(fade);
        ctx.fillRect(x, y, 3.2, 1.3);
      }
  },
  // Dotted orbits: concentric rings of tiny dots, each with a lit arc rotating at its own speed.
  orbits(ctx, w, h, t, color) {
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 3;
    ctx.fillStyle = color;
    for (let r = 10, k = 0; r <= R; r += 9, k++) {
      const n = Math.max(6, Math.floor((TAU * r) / 6));
      const speed = (k % 2 ? -1 : 1) * (0.05 + 0.035 * ((k * 7) % 5));
      const arc = 0.22 + 0.12 * Math.sin(k * 1.3);
      for (let i = 0; i < n; i++) {
        const f = (((i / n - t * speed) % 1) + 1) % 1;
        const lit = f < arc;
        const a = (i / n) * TAU;
        ctx.globalAlpha = lit ? 0.35 + 0.65 * (1 - f / arc) : 0.18;
        ctx.beginPath();
        ctx.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), lit ? 1.5 : 0.85, 0, TAU);
        ctx.fill();
      }
    }
  },
  // Dot bars: a dot-matrix column chart breathing like live data.
  bars(ctx, w, h, t, color) {
    const step = 6, cols = Math.floor(w / step), rows = Math.floor(h / step);
    ctx.fillStyle = color;
    for (let c = 0; c < cols; c++) {
      const v = (0.55 + 0.45 * Math.sin(c * 0.33 + t * 1.5)) * (0.65 + 0.35 * Math.sin(c * 0.09 - t * 0.6));
      const lit = Math.round(v * rows * 0.9);
      for (let r = 0; r < rows; r++) {
        const on = rows - r <= lit;
        ctx.globalAlpha = on ? 0.45 + 0.55 * ((rows - r) / Math.max(lit, 1)) : 0.12;
        ctx.beginPath();
        ctx.arc(c * step + step / 2, r * step + step / 2, on ? 1.3 : 0.7, 0, TAU);
        ctx.fill();
      }
    }
  },
};

/** Runs `frame(t)` every animation frame while the element is visible. Returns cleanup. */
export function runWhileVisible(el: Element, frame: (t: number) => void, still = 1.2) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    frame(still);
    return () => {};
  }
  let raf = 0, visible = false, start = 0, acc = 0;
  const loop = (now: number) => {
    if (!start) start = now;
    frame(acc + (now - start) / 1000);
    raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver(([e]) => {
    if (e!.isIntersecting && !visible) {
      visible = true;
      start = 0;
      raf = requestAnimationFrame(loop);
    } else if (!e!.isIntersecting && visible) {
      visible = false;
      acc += start ? (performance.now() - start) / 1000 : 0;
      cancelAnimationFrame(raf);
    }
  });
  io.observe(el);
  frame(still);
  return () => {
    io.disconnect();
    cancelAnimationFrame(raf);
  };
}

export function Halftone({ variant, color, size = 200, className }: { variant: HalftoneVariant; color: string; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = size * dpr;
    c.height = size * dpr;
    return runWhileVisible(c, (t) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      DRAW[variant](ctx, size, size, t, color);
      ctx.globalAlpha = 1;
    });
  }, [variant, color, size]);
  return <canvas ref={ref} aria-hidden className={className} style={{ width: size, height: size }} />;
}

/**
 * Hero "photo" cell: a radial dot halftone under yellow squares that wander one step at a time
 * across a 4-row checkerboard (the reference's face-cell behaviour, with our own artwork).
 */
export function SquaresCell() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    let W = 0, H = 0, size = 0, cols = 0;
    let squares: { c: number; r: number }[] = [];
    let moving: { sq: { c: number; r: number }; to: { c: number; r: number }; next: number } | null = null;
    let idleUntil = 2.2;

    const free = () => {
      const taken = new Set(squares.map((s) => s.r * cols + s.c));
      const out: { c: number; r: number }[] = [];
      for (let r = 0; r < 4; r++) for (let col = r % 2; col < cols; col += 2) if (!taken.has(r * cols + col)) out.push({ c: col, r });
      return out;
    };
    const seed = () => {
      squares = squares.filter((s) => s.c < cols);
      while (squares.length < 6) {
        const f = free();
        if (!f.length) break;
        squares.push(f[Math.floor(Math.random() * f.length)]!);
      }
    };
    const ro = new ResizeObserver(() => {
      const r = c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      W = r.width;
      H = r.height;
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      size = H / 4;
      cols = Math.max(1, Math.floor(W / size));
      seed();
    });
    ro.observe(c);

    const stop = runWhileVisible(c, (t) => {
      if (!W) return;
      // Step logic: every 2.2 s pick a square and walk it, one cell per 0.3 s, to a free target.
      if (!moving && t > idleUntil) {
        const f = free();
        const sq = squares[Math.floor(Math.random() * squares.length)];
        if (sq && f.length) moving = { sq, to: f[Math.floor(Math.random() * f.length)]!, next: t };
        else idleUntil = t + 2.2;
      }
      if (moving && t >= moving.next) {
        const { sq, to } = moving;
        if (sq.c === to.c && sq.r === to.r) {
          moving = null;
          idleUntil = t + 2.2;
        } else {
          sq.c += Math.sign(to.c - sq.c);
          sq.r += Math.sign(to.r - sq.r);
          moving.next = t + 0.3;
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // Halftone "portrait": dots sized by a soft blob that drifts slowly.
      const step = 5;
      const bx = W * (0.38 + 0.04 * Math.sin(t * 0.4)), by = H * 0.55;
      ctx.fillStyle = "#ADEDA5";
      for (let y = step / 2; y < H; y += step)
        for (let x = step / 2; x < W; x += step) {
          const d = Math.hypot((x - bx) / (W * 0.42), (y - by) / (H * 0.62));
          const v = Math.max(0, 1 - d) * (0.75 + 0.25 * Math.sin(x * 0.08 + y * 0.05 + t));
          if (v < 0.04) continue;
          ctx.globalAlpha = 0.25 + 0.6 * v;
          ctx.beginPath();
          ctx.arc(x, y, 0.4 + 1.6 * v, 0, TAU);
          ctx.fill();
        }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#F0ED92";
      for (const s of squares) ctx.fillRect(Math.round(s.c * size), Math.round(s.r * size), Math.ceil(size), Math.ceil(size));
    }, 0);
    return () => {
      stop();
      ro.disconnect();
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
