"use client";
import { useEffect, useRef } from "react";
import { ICONS, LW, type IconKey } from "@/components/landing/icons";

/**
 * One of Writeoff's line icons in the hero's pixel style.
 *
 * - "hover": rests as coarse pixels; when the nearest `[data-pixel-hover]` ancestor (or the parent) is
 *   hovered or focused, it resolves to the sharp icon and plays its short animation, then pixelates
 *   back when the pointer leaves.
 * - "loop": resolves in from pixels when it scrolls into view, then replays its animation every few
 *   seconds (for page heroes).
 *
 * Reduced motion: the sharp icon, still.
 */
const PAD = 4; // units of padding around the 48-unit drawing

export function PixelIcon({ name, size = 40, mode = "hover", className }: { name: IconKey; size?: number; mode?: "hover" | "loop"; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const icon = ICONS[name];
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const S = Math.round(size * dpr);
    c.width = c.height = S;
    const box = 48 + PAD * 2;
    const off = document.createElement("canvas");
    off.width = off.height = 128;
    const octx = off.getContext("2d", { willReadFrequently: true })!;
    const [r, g, b] = icon.color.rgb;

    const sharp = (p: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, S, S);
      const u = S / box;
      ctx.setTransform(u, 0, 0, u, PAD * u, PAD * u);
      icon.draw(ctx, p, icon.color.hex, LW * (box / 56));
    };
    // Low-resolution render, alpha thresholded, scaled up without smoothing.
    const pixel = (blockCss: number, alpha = 1) => {
      const n = Math.max(6, Math.min(128, Math.ceil(size / blockCss)));
      const u = n / box;
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, 128, 128);
      octx.setTransform(u, 0, 0, u, PAD * u, PAD * u);
      icon.draw(octx, 0, icon.color.hex, Math.max(LW, 0.42 * (box / n)));
      const img = octx.getImageData(0, 0, n, n);
      const d = img.data;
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

    const REST = Math.max(1.5, size / 20); // block size at rest: about 20 cells across
    let raf = 0;
    let timer = 0;
    const tween = (ms: number, step: (e: number) => void, then?: () => void) => {
      cancelAnimationFrame(raf);
      let t0 = 0;
      const f = (now: number) => {
        if (!t0) t0 = now;
        const e = Math.min((now - t0) / ms, 1);
        step(e);
        if (e < 1) raf = requestAnimationFrame(f);
        else then?.();
      };
      raf = requestAnimationFrame(f);
    };
    const blockAt = (from: number, to: number, e: number) => from + (to - from) * (1 - (1 - e) ** 3);

    if (mode === "hover") {
      let level = REST; // current block size, so a quick leave reverses from where it is
      pixel(REST);
      const target = (c.closest("[data-pixel-hover]") as HTMLElement | null) ?? c.parentElement ?? c;
      const enter = () => {
        clearTimeout(timer);
        const from = level;
        tween(320, (e) => pixel((level = blockAt(from, 1, e))), () => {
          level = 1;
          sharp(0);
          tween(icon.idleMs, (e) => sharp(e), () => sharp(0));
        });
      };
      const leave = () => {
        const from = level;
        timer = window.setTimeout(() => tween(260, (e) => pixel((level = blockAt(from, REST, e)))), 60);
      };
      target.addEventListener("pointerenter", enter);
      target.addEventListener("pointerleave", leave);
      target.addEventListener("focusin", enter);
      target.addEventListener("focusout", leave);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        target.removeEventListener("pointerenter", enter);
        target.removeEventListener("pointerleave", leave);
        target.removeEventListener("focusin", enter);
        target.removeEventListener("focusout", leave);
      };
    }

    // loop: resolve in when visible, then replay the idle animation every few seconds.
    pixel(size / 5, 0.4);
    let started = false;
    const idle = () => {
      tween(icon.idleMs, (e) => sharp(e), () => {
        sharp(0);
        timer = window.setTimeout(idle, 2600);
      });
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting || started) return;
      started = true;
      tween(1000, (t) => pixel(blockAt(size / 5, 1, t), 0.4 + 0.6 * t), () => {
        sharp(0);
        timer = window.setTimeout(idle, 900);
      });
    });
    io.observe(c);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [name, size, mode]);

  return <canvas ref={ref} aria-hidden className={className} style={{ width: size, height: size }} />;
}
