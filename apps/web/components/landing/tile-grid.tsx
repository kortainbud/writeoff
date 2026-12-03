"use client";
import { useEffect, useRef, useState } from "react";
import { SquaresCell } from "@/components/landing/halftone";
import { ICONS, LW, type IconKey } from "@/components/landing/icons";

/**
 * Hero tile grid. Line icons resolve in from coarse pixels, play a short idle animation, dissolve
 * back to pixels, then reappear in another free cell (same interaction as the reference hero).
 * Icons and drawings are our own.
 */

const CSS = 112; // canvas css px; the 48-unit icon sits in the middle half

const KEYS = Object.keys(ICONS) as IconKey[];

function Tile({ k, onDone }: { k: IconKey; onDone: () => void }) {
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
    const icon = ICONS[k];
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
            {i === PHOTO ? <SquaresCell /> : who ? <Tile key={`${who[0]}-${who[1].gen}`} k={who[0] as IconKey} onDone={() => finished(who[0])} /> : null}
          </div>
        );
      })}
    </div>
  );
}
