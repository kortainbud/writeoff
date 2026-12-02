"use client";
import { useEffect, useRef, useState } from "react";
import { SquaresCell } from "@/components/landing/halftone";

/**
 * Hero tile grid. Line icons resolve in from coarse pixels, play a short idle animation, dissolve
 * back to pixels, then reappear in another free cell (same interaction as the reference hero).
 * Icons and drawings are our own.
 */

type RGB = [number, number, number];
const GREEN = { hex: "#ADEDA5", rgb: [173, 237, 165] as RGB };
const PURPLE = { hex: "#9D8FE6", rgb: [157, 143, 230] as RGB };
const ORANGE = { hex: "#FF9857", rgb: [255, 152, 87] as RGB };
const CYAN = { hex: "#96E7FE", rgb: [150, 231, 254] as RGB };
const YELLOW = { hex: "#F0ED92", rgb: [240, 237, 146] as RGB };
const LW = 2.142857;
const CSS = 112; // canvas css px; the 48-unit icon sits in the middle half
const easeInOut = (e: number) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type IconDef = {
  color: { hex: string; rgb: RGB };
  idleMs: number;
  /** Draw in 48-unit space. p = idle progress 0..1 (the resting pose is p = 0). */
  draw: (ctx: CanvasRenderingContext2D, p: number, color: string, lw: number) => void;
};

// Pound sign: hook, stem curving into the base bar, and the crossbar.
const POUND = "M31.5 13.5a7.5 7.5 0 0 0-14 3.5v12c0 4-1.5 7-4.5 9h22M12.5 26h13";
const WALLET = "M10 14h24a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4h20v6M38 22h-8a5 5 0 0 0 0 10h8";

const ICONS: Record<string, IconDef> = {
  // Coin spinning on its edge.
  coin: {
    color: GREEN,
    idleMs: 2200,
    draw(ctx, p, color, lw) {
      const a = easeInOut(p) * Math.PI * 4;
      const rx = Math.max(15 * Math.abs(Math.cos(a)), 0.6);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.ellipse(24, 24, rx, 15, 0, 0, Math.PI * 2);
      ctx.moveTo(24 + rx * 0.6, 24);
      ctx.ellipse(24, 24, rx * 0.6, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  // Wallet that draws itself on.
  wallet: {
    color: ORANGE,
    idleMs: 1600,
    draw(ctx, p, color, lw) {
      const path = new Path2D(WALLET);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = ctx.lineJoin = "round";
      if (p > 0 && p < 1) {
        const L = 150;
        const e = (1 - Math.cos(Math.PI * p)) / 2;
        ctx.setLineDash([L * e, L]);
      }
      ctx.stroke(path);
      ctx.setLineDash([]);
    },
  },
  // Swap arrows with dots flowing between them.
  swap: {
    color: PURPLE,
    idleMs: 4200,
    draw(ctx, p, color, lw) {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(16, 40);
      ctx.lineTo(16, 8);
      ctx.moveTo(9, 15);
      ctx.lineTo(16, 8);
      ctx.lineTo(23, 15);
      ctx.moveTo(32, 8);
      ctx.lineTo(32, 40);
      ctx.moveTo(25, 33);
      ctx.lineTo(32, 40);
      ctx.lineTo(39, 33);
      ctx.stroke();
      if (p > 0 && p < 1) {
        const fade = clamp01(p * 8) * clamp01((1 - p) * 8) 
        for (let i = 0; i < 3; i++) {
          const f = (p * 5 + i / 3) % 1;
          const s = Math.min(f / 0.2, (1 - f) / 0.2, 1) * fade;
          ctx.beginPath();
          ctx.arc(24, 8 + 32 * f, 1.6 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  },
  // Pound sign that writes itself, then gets its tick: the tax worked out.
  pound: {
    color: YELLOW,
    idleMs: 1800,
    draw(ctx, p, color, lw) {
      const path = new Path2D(POUND);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = ctx.lineJoin = "round";
      if (p > 0 && p < 1) {
        const L = 75;
        const e = (1 - Math.cos(Math.PI * Math.min(1, p * 1.25))) / 2;
        ctx.setLineDash([L * e, L]);
      }
      ctx.stroke(path);
      ctx.setLineDash([]);
    },
  },
  // Report whose lines write in one by one.
  report: {
    color: CYAN,
    idleMs: 2400,
    draw(ctx, p, color, lw) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(28, 6);
      ctx.lineTo(13, 6);
      ctx.quadraticCurveTo(10, 6, 10, 9);
      ctx.lineTo(10, 39);
      ctx.quadraticCurveTo(10, 42, 13, 42);
      ctx.lineTo(35, 42);
      ctx.quadraticCurveTo(38, 42, 38, 39);
      ctx.lineTo(38, 16);
      ctx.closePath();
      ctx.moveTo(28, 6);
      ctx.lineTo(28, 16);
      ctx.lineTo(38, 16);
      ctx.stroke();
      const lines = [[16, 23, 32], [16, 29, 32], [16, 35, 26]] as const;
      ctx.beginPath();
      lines.forEach(([x0, y, x1], i) => {
        const e = p === 0 ? 1 : clamp01((p - i * 0.18) / 0.3);
        if (e <= 0) return;
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + (x1 - x0) * e, y);
      });
      ctx.stroke();
    },
  },
};
const KEYS = Object.keys(ICONS);

function Tile({ k, onDone }: { k: string; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const icon = ICONS[k]!;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const S = Math.round(CSS * dpr);
    c.width = c.height = S;
    const off = document.createElement("canvas");
    off.width = off.height = 128;
    const octx = off.getContext("2d", { willReadFrequently: true })!;

    const sharp = (p: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, S, S);
      const u = S / 96;
      ctx.setTransform(u, 0, 0, u, 24 * u, 24 * u);
      icon.draw(ctx, p, icon.color.hex, LW);
    };
    // Render at low resolution, threshold alpha, colour it, and scale up without smoothing.
    const pixel = (blockCss: number, alpha: number) => {
      const n = Math.max(3, Math.min(128, Math.ceil(CSS / blockCss)));
      const u = n / 96;
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, 128, 128);
      octx.setTransform(u, 0, 0, u, 24 * u, 24 * u);
      icon.draw(octx, 0, icon.color.hex, Math.max(LW, 0.55 * (96 / n)));
      const img = octx.getImageData(0, 0, n, n);
      const d = img.data;
      const [r, g, b] = icon.color.rgb;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
        d[i + 3] = d[i + 3]! >= 64 ? 255 : 0;
      }
      octx.putImageData(img, 0, 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = alpha;
      ctx.drawImage(off, 0, 0, n, n, 0, 0, S, S);
      ctx.globalAlpha = 1;
    };

    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sharp(0);
      return;
    }
    let raf = 0, timer = 0;
    const tween = (ms: number, step: (e: number) => void, then: () => void) => {
      let t0 = 0;
      const f = (now: number) => {
        if (!t0) t0 = now;
        const e = Math.min((now - t0) / ms, 1);
        step(e);
        if (e < 1) raf = requestAnimationFrame(f);
        else then();
      };
      raf = requestAnimationFrame(f);
    };
    const block = (e: number) => 1 + e * e * 19; // e=1 coarse, e=0 fine
    // enter → rest → idle animation → rest → exit
    tween(1000, (e) => pixel(block(1 - e), 1 - (1 - e) ** 3), () => {
      sharp(0);
      timer = window.setTimeout(() => {
        tween(icon.idleMs, (e) => sharp(e), () => {
          sharp(0);
          timer = window.setTimeout(() => {
            tween(900, (e) => pixel(block(e), 1 - e ** 3), () => {
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.clearRect(0, 0, S, S);
              done.current();
            });
          }, 1400);
        });
      }, 1200);
    });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [k]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none" style={{ width: CSS, height: CSS }} />;
}

const BORDERS = ["", "border-l", "border-t", "border-l border-t", "border-t max-lg:hidden", "border-l border-t max-lg:hidden", "border-t max-lg:hidden", "border-l border-t max-lg:hidden"];
const PHOTO = 2;

export function HeroTiles() {
  const [place, setPlace] = useState<Record<string, { cell: number; gen: number }>>({});
  const waiting = useRef<string[]>([]);
  const timers = useRef<number[]>([]);
  const gen = useRef(0);

  useEffect(() => {
    const wide = () => matchMedia("(min-width: 1024px)").matches;
    const start = wide() ? { pound: 0, wallet: 1, swap: 4, report: 7 } : { pound: 0, wallet: 1, swap: 3 };
    const all = Object.fromEntries(Object.entries(start).map(([k, cell]) => [k, { cell, gen: 0 }]));
    waiting.current = KEYS.filter((k) => !(k in all));
    setPlace(all);
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, []);

  const placeRef = useRef(place);
  useEffect(() => {
    placeRef.current = place;
  });

  const finished = (k: string) => {
    const prev = placeRef.current[k];
    const without = { ...placeRef.current };
    delete without[k];
    placeRef.current = without;
    setPlace(without);
    waiting.current.push(k);
    timers.current.push(
      window.setTimeout(() => {
        const now = placeRef.current;
        const n = matchMedia("(min-width: 1024px)").matches ? 8 : 4;
        const used = new Set(Object.values(now).map((v) => v.cell));
        const free = Array.from({ length: n }, (_, i) => i).filter((i) => i !== PHOTO && !used.has(i) && i !== prev?.cell);
        const who = waiting.current.shift();
        if (!who) return;
        if (!free.length) {
          waiting.current.unshift(who);
          return;
        }
        const next = { ...now, [who]: { cell: free[Math.floor(Math.random() * free.length)]!, gen: ++gen.current } };
        placeRef.current = next;
        setPlace(next);
      }, 450),
    );
  };

  return (
    <div className="grid grid-cols-2 border-t border-white/30 max-lg:auto-rows-[minmax(8rem,1fr)] lg:grid-rows-4 lg:border-l lg:border-t-0">
      {BORDERS.map((b, i) => {
        const who = Object.entries(place).find(([, v]) => v.cell === i);
        return (
          <div key={i} className={`grid place-items-center overflow-hidden border-white/30 ${b} ${i === PHOTO ? "relative" : ""}`}>
            {i === PHOTO ? <SquaresCell /> : who ? <Tile key={`${who[0]}-${who[1].gen}`} k={who[0]} onDone={() => finished(who[0])} /> : null}
          </div>
        );
      })}
    </div>
  );
}
