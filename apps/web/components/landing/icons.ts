/**
 * Writeoff's line icons, drawn in a 48-unit box. Shared by the hero tile grid, the Products menu and
 * the product pages (PixelIcon), so every place shows the same drawings and the same pixel effect.
 */

export type RGB = [number, number, number];
const GREEN = { hex: "#ADEDA5", rgb: [173, 237, 165] as RGB };
const PURPLE = { hex: "#9D8FE6", rgb: [157, 143, 230] as RGB };
const ORANGE = { hex: "#FF9857", rgb: [255, 152, 87] as RGB };
const CYAN = { hex: "#96E7FE", rgb: [150, 231, 254] as RGB };
const YELLOW = { hex: "#F0ED92", rgb: [240, 237, 146] as RGB };
export const LW = 2.142857;
export const easeInOut = (e: number) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2);
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type IconKey = "coin" | "wallet" | "swap" | "pound" | "report";
export type IconDef = {
  color: { hex: string; rgb: RGB };
  idleMs: number;
  /** Draw in 48-unit space. p = idle progress 0..1 (the resting pose is p = 0). */
  draw: (ctx: CanvasRenderingContext2D, p: number, color: string, lw: number) => void;
};

// Pound sign: hook, stem curving into the base bar, and the crossbar.
const POUND = "M31.5 13.5a7.5 7.5 0 0 0-14 3.5v12c0 4-1.5 7-4.5 9h22M12.5 26h13";
const WALLET = "M10 14h24a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4h20v6M38 22h-8a5 5 0 0 0 0 10h8";

export const ICONS: Record<IconKey, IconDef> = {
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
