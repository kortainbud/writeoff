"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Scripted, looping "screen recordings" of the Writeoff app for the landing page's numbered
 * sections. Built in HTML so they stay sharp and small. Every figure, token and address is an
 * invented example.
 */

const W = 1200, H = 675;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (e: number) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2);
const SEL = "#2d55c9";
/** Currency for the invented demo figures (rescaled from the authored GBP values). */
export type DemoCur = { sym: string; rate: number; numLocale: string; tax: "uk" | "us" | "pnl"; currency: string };
const GBP: DemoCur = { sym: "£", rate: 1, numLocale: "en-GB", tax: "uk", currency: "GBP" };
function money(gbp: number, c: DemoCur, signed = false) {
  const v = gbp * c.rate;
  const dp = Math.abs(v) >= 1000 ? 0 : 2;
  const s = `${c.sym}${Math.abs(v).toLocaleString(c.numLocale, { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
  return signed ? (v < 0 ? `−${s}` : `+${s}`) : s;
}
/** Playback speed of the scripted demos (1 = as authored). */
const SPEED = 1.6;

/** Loop clock: advances only while visible and not paused; frozen frame under reduced motion. */
function useLoop(duration: number, still: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(still);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
      return;
    }
    let raf = 0, last = 0, acc = 0, visible = false, lastSet = 0;
    const loop = (now: number) => {
      if (last && !pausedRef.current) acc = (acc + (now - last) * SPEED) % duration;
      last = now;
      if (now - lastSet > 30) {
        lastSet = now;
        setT(acc);
      }
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e!.isIntersecting && !visible) {
        visible = true;
        last = 0;
        raf = requestAnimationFrame(loop);
      } else if (!e!.isIntersecting && visible) {
        visible = false;
        cancelAnimationFrame(raf);
      }
    }, { threshold: 0.25 });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [duration]);
  return { ref, t, paused, setPaused, reduced };
}

/** Scales a fixed 1200×675 design to the available width, like a video. */
function Stage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setS(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative w-full" style={{ height: s ? H * s : undefined, aspectRatio: s ? undefined : `${W}/${H}` }}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${s || 0.0001})` }}>
        {children}
      </div>
    </div>
  );
}

type Key = [number, number, number]; // time ms, x, y
function cursorAt(t: number, keys: Key[]) {
  if (t <= keys[0]![0]) return { x: keys[0]![1], y: keys[0]![2] };
  for (let i = 1; i < keys.length; i++) {
    const [t1, x1, y1] = keys[i]!;
    const [t0, x0, y0] = keys[i - 1]!;
    if (t <= t1) {
      const e = ease(seg(t, t0, t1));
      return { x: x0 + (x1 - x0) * e, y: y0 + (y1 - y0) * e };
    }
  }
  const k = keys[keys.length - 1]!;
  return { x: k[1], y: k[2] };
}

function Cursor({ t, keys, clicks }: { t: number; keys: Key[]; clicks: number[] }) {
  const { x, y } = cursorAt(t, keys);
  const press = clicks.reduce((m, c) => Math.max(m, t >= c && t < c + 320 ? 1 - (t - c) / 320 : 0), 0);
  return (
    <div className="pointer-events-none absolute z-30" style={{ left: x, top: y }}>
      <div
        className="absolute -left-[46px] -top-[46px] size-[92px] rounded-full bg-white/10 backdrop-blur-[1px]"
        style={{ transform: `scale(${1 - press * 0.22})`, boxShadow: press ? `0 0 0 ${press * 10}px rgba(255,255,255,${press * 0.12})` : undefined }}
      />
      <svg width="22" height="28" viewBox="0 0 22 28" className="relative -left-[3px] -top-[2px] drop-shadow-[0_1px_1px_rgba(0,0,0,.6)]">
        <path d="M2 2v20l5.2-4.6 3.6 8.2 3.4-1.5-3.6-8H18z" fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function Window({ children, t, duration }: { children: ReactNode; t: number; duration: number }) {
  // Fade in at the start of each loop and out at the end, like the reference recordings.
  const o = Math.min(seg(t, 0, 500), 1 - seg(t, duration - 500, duration));
  return (
    <div className="absolute inset-0 bg-[#292524]">
      <div
        className="absolute left-[70px] right-[70px] top-[34px] h-[700px] overflow-hidden rounded-[14px] border border-white/10 bg-[#1f1d1c] shadow-[0_20px_60px_rgba(0,0,0,.45)]"
        style={{ opacity: 0.35 + 0.65 * o }}
      >
        <div className="flex h-[44px] items-center gap-2 px-4">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <svg width="18" height="14" viewBox="0 0 18 14" className="ml-4 text-white/35" aria-hidden>
            <rect x="1" y="1" width="16" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <path d="M6.5 1v12" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </div>
        <div className="flex h-[calc(100%-44px)]">{children}</div>
      </div>
    </div>
  );
}

const NAV = ["Dashboard", "Trades", "Tokens", "Fix-it", "Report"];
function Sidebar({ active, fix }: { active: string; fix?: number }) {
  return (
    <div className="flex w-[230px] shrink-0 flex-col px-3 pb-4 text-[15px]">
      <p className="px-2 pb-2 text-[13px] text-white/40">Wallets</p>
      {[["Main", "#ADEDA5"], ["Degen", "#FF9857"], ["Cold", "#9D8FE6"]].map(([n, c]) => (
        <div key={n} className="flex items-center gap-3 rounded-lg px-2 py-2 text-white/75">
          <span className="size-2.5 rounded-full" style={{ background: c }} />
          {n}
        </div>
      ))}
      <div className="mt-2 flex items-center gap-3 px-2 py-2 text-white/40">
        <span className="text-lg leading-none">+</span> Add wallet
      </div>
      <div className="mt-auto space-y-0.5">
        {NAV.map((n) => (
          <div
            key={n}
            className="flex items-center justify-between rounded-lg px-3 py-2"
            style={{ background: n === active ? SEL : undefined, color: n === active ? "#fff" : "rgba(255,255,255,.55)" }}
          >
            {n}
            {n === "Fix-it" && fix !== undefined ? <span className="font-mono text-[13px] text-[#ffd541]">{fix}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function PlayButton({ paused, onToggle, progress }: { paused: boolean; onToggle: () => void; progress: number }) {
  const C = 2 * Math.PI * 22;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={paused ? "Play demo" : "Pause demo"}
      className="absolute bottom-4 right-4 z-40 grid size-12 cursor-pointer place-items-center rounded-full bg-black/20 text-white backdrop-blur-md transition hover:bg-black/30 max-sm:bottom-3 max-sm:right-3 max-sm:size-10"
    >
      <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeOpacity=".9" strokeWidth="2" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
      </svg>
      <svg className="relative size-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        {paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
      </svg>
    </button>
  );
}

function Shell({ duration, still, render, label }: { duration: number; still: number; render: (t: number) => ReactNode; label: string }) {
  const { ref, t, paused, setPaused, reduced } = useLoop(duration, still);
  return (
    <div ref={ref} className="relative overflow-hidden" role="img" aria-label={label}>
      <div className="mask-[linear-gradient(to_bottom,transparent,#000_24px)] max-lg:-ml-[5%] max-lg:w-[110%]">
        <Stage>{render(t)}</Stage>
      </div>
      {reduced ? null : <PlayButton paused={paused} onToggle={() => setPaused((p) => !p)} progress={t / duration} />}
    </div>
  );
}

/* ---------------- 01 · Paste wallets ---------------- */
const ADDRS = ["7Hq3XKe9WbZx2mTn8sPfLr7cVy3HdJa6GuB1oEi5Xw", "Bv4LmQ2pZt8RkYc6NwFh3JsD9aXe5GuT1oPi7Kd2Mr", "9xQeTm4bWc7ZpLk2RfN8sVy3HgJa6DuE1oBi5Xt4mB"];
function PasteDemo(t: number) {
  const D = 11000;
  const typed = ADDRS.map((a, i) => {
    const s = 700 + i * 1500;
    return a.slice(0, Math.round(seg(t, s, s + 1100) * a.length));
  });
  const started = t >= 7300;
  const prog = seg(t, 7700, 10200);
  const lines = typed.filter((l) => l.length).length;
  return (
    <Window t={t} duration={D}>
      <Sidebar active="Dashboard" />
      <div className="relative flex-1 rounded-tl-xl border-l border-t border-white/8 bg-[#191716] px-12 pt-10">
        <h3 className="text-[30px] font-semibold tracking-[-0.03em] text-white">Add your wallets</h3>
        <p className="mt-2 text-[17px] text-white/50">One per line. We only read public transaction history.</p>
        <div className="mt-7 h-[220px] rounded-xl border border-white/12 bg-[#141211] p-5 font-mono text-[16px] leading-[2.2] text-white/85">
          {typed.map((l, i) =>
            l.length ? (
              <div key={i} className="flex items-center justify-between">
                <span>
                  {l}
                  {l.length < ADDRS[i]!.length ? <span className="ml-px inline-block h-[18px] w-[2px] translate-y-[3px] bg-white/80" /> : null}
                </span>
                {l.length === ADDRS[i]!.length ? (
                  <span className="rounded-md bg-[#253f30] px-2 text-[13px] leading-[24px] text-[#a7e68f]" style={{ opacity: seg(t, 700 + i * 1500 + 1100, 700 + i * 1500 + 1400) }}>
                    valid
                  </span>
                ) : null}
              </div>
            ) : null,
          )}
        </div>
        <div className="mt-6 flex items-center justify-between">
          <div className="flex gap-3 font-mono text-[14px] uppercase tracking-[.06em] text-white/45">
            <span className="rounded-md border border-white/15 px-3 py-1.5">United Kingdom</span>
            <span className="rounded-md border border-white/15 px-3 py-1.5">2025/26</span>
          </div>
          <div className="flex items-center gap-5">
            <span className="font-mono text-[14px] text-white/45">{lines} wallet{lines === 1 ? "" : "s"}</span>
            <span
              className="rounded-lg px-6 py-3.5 text-[16px] font-semibold"
              style={{ background: started ? "#8fcf78" : "#a7e68f", color: "#0b1d0b", boxShadow: t > 6500 && !started ? "0 0 0 4px rgba(167,230,143,.25)" : undefined }}
            >
              {started ? "Starting…" : "Start import"}
            </span>
          </div>
        </div>
        {started ? (
          <div className="mt-8 rounded-xl border border-white/10 bg-[#141211] p-5" style={{ opacity: seg(t, 7400, 7800) }}>
            <div className="flex justify-between font-mono text-[14px] text-white/60">
              <span>Reading history</span>
              <span>{Math.round(prog * 18204).toLocaleString("en-GB")} transactions</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[#a7e68f]" style={{ width: `${prog * 100}%` }} />
            </div>
          </div>
        ) : null}
      </div>
      <Cursor t={t} keys={[[0, 829, 565], [5600, 829, 565], [6600, 942, 462], [9500, 942, 462], [10600, 829, 565]]} clicks={[7200]} />
    </Window>
  );
}

/* ---------------- 02 · Read every trade ---------------- */
const TRADES: [string, string, number | string, boolean][] = [
  ["SELL", "GLORP", 36.56, true],
  ["BUY", "MOONCAT", "−0.85 SOL", false],
  ["SELL", "DUSTY", -12.4, false],
  ["SELL", "ZAPZAP", 8.02, true],
  ["BUY", "GLORP", "−1.20 SOL", false],
  ["SELL", "WEN", 102.15, true],
  ["BUY", "DUSTY", "−0.40 SOL", false],
];
const TIMES = ["14 Nov 10:42:07", "14 Nov 10:39:51", "14 Nov 09:58:02", "13 Nov 22:14:40", "13 Nov 21:03:18", "13 Nov 18:47:29", "12 Nov 16:20:11"];
function TradesDemo(t: number, c: DemoCur = GBP) {
  const D = 14000;
  const shown = Math.min(TRADES.length, Math.floor(seg(t, 200, 3800) * TRADES.length + 0.0001));
  const rows = TRADES.slice(TRADES.length - shown).map((r, i) => ({ r, i: TRADES.length - shown + i }));
  const selected = t >= 5600 ? 0 : -1;
  const read = Math.round(seg(t, 0, 4200) * 1311);
  const rules: [string, string, string][] =
    c.tax === "uk"
      ? [["Same day", "400,000", money(8.2, c)], ["30 days", "0", money(0, c)], ["Pool", "800,000", money(16.44, c)]]
      : [["Buy 12 Nov", "400,000", money(8.2, c)], ["Buy 13 Nov", "800,000", money(16.44, c)]];
  return (
    <Window t={t} duration={D}>
      <Sidebar active="Trades" />
      <div className="flex flex-1 rounded-tl-xl border-l border-t border-white/8 bg-[#191716]">
        <div className="w-[370px] shrink-0 border-r border-white/8 px-4 pt-6">
          <div className="flex items-center justify-between px-2">
            <h3 className="text-[27px] font-semibold tracking-[-0.03em] text-white">Trades</h3>
            <span className="font-mono text-[13px] text-white/45">{read.toLocaleString("en-GB")} read</span>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-lg border border-white/12 px-3 py-2.5 text-[15px] text-white/75">
            All wallets
            <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
          </div>
          <div className="mt-3 space-y-1">
            {rows.map(({ r: [side, tok, amt, gain], i }, k) => {
              const isSel = i === selected;
              const appear = seg(t, 200 + (TRADES.length - 1 - i) * (3600 / TRADES.length), 200 + (TRADES.length - 1 - i) * (3600 / TRADES.length) + 350);
              return (
                <div
                  key={i}
                  className="relative rounded-lg px-4 py-3"
                  style={{ background: isSel ? SEL : undefined, opacity: k === 0 ? appear : 1, transform: k === 0 ? `translateY(${(1 - appear) * -10}px)` : undefined }}
                >
                  <div className="flex justify-between text-[15px]">
                    <span className="text-white/90">{side} <span className="text-white/60">{tok}</span></span>
                    <span className="font-mono" style={{ color: side === "BUY" ? "rgba(255,255,255,.55)" : gain ? "#05df72" : "#ff6568" }}>{typeof amt === "number" ? money(amt, c, true) : amt}</span>
                  </div>
                  <p className="mt-1 font-mono text-[12.5px]" style={{ color: isSel ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.35)" }}>{TIMES[i]}</p>
                  <span className="absolute right-0 top-2 h-[calc(100%-16px)] w-[2px] rounded-full" style={{ background: side === "BUY" ? "#57534d" : gain ? "#05df72" : "#ff6568" }} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex-1 px-9 pt-7">
          {selected < 0 ? (
            <div className="grid h-[420px] place-items-center text-[17px] text-white/30">Select a trade to see how it was matched</div>
          ) : (
            <div style={{ opacity: seg(t, 5650, 6000) }}>
              <h3 className="text-[27px] font-semibold tracking-[-0.03em] text-white">
                SELL <span className="text-white/45">1,200,000 GLORP</span>
              </h3>
              <div className="mt-3 flex gap-6 font-mono text-[13px] text-white/40">
                <span>Main wallet</span>
                <span>14 Nov 10:42:07</span>
                <span className="text-white/65 underline underline-offset-2">Solscan</span>
              </div>
              <p className="mt-8 text-[18px] font-semibold text-white/85">Matching</p>
              <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
                {rules.map(([rule, qty, cost], i) => (
                  <div key={rule} className="flex justify-between border-b border-white/8 px-5 py-3.5 text-[15px] last:border-0" style={{ opacity: seg(t, 6300 + i * 500, 6600 + i * 500) }}>
                    <span className="w-[140px] text-white/80">{rule}</span>
                    <span className="flex-1 font-mono text-white/55">{qty}</span>
                    <span className="font-mono text-white/80">cost {cost}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3" style={{ opacity: seg(t, 8200, 8600) }}>
                {[["Proceeds", money(61.2, c), "#f5f5f4"], ["Cost", money(24.64, c), "#f5f5f4"], ["Gain", money(36.56, c, true), "#05df72"]].map(([l, v, c]) => (
                  <div key={l} className="rounded-xl border border-white/10 px-4 py-3">
                    <p className="font-mono text-[12px] uppercase tracking-[.06em] text-white/40">{l}</p>
                    <p className="mt-1 font-mono text-[24px]" style={{ color: c }}>{v}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <Cursor t={t} keys={[[0, 929, 565], [4300, 929, 565], [5300, 414, 214], [9000, 414, 214], [10500, 929, 565]]} clicks={[5500]} />
    </Window>
  );
}

/* ---------------- 03 · Fix-it, then download ---------------- */
const QS: [string, string, string[]][] = [
  ["Where did this 40 SOL come from?", "Received from 9xQe…T4mB · 3 Nov 18:20", ["Another wallet of mine", "Bought on an exchange", "Payment or income", "An airdrop or gift"]],
  ["Is this token spam?", "212,000 FREEGIFT arrived unasked · 5 Nov 02:11", ["Yes, hide it", "No, it's real", "Not sure", "Skip for now"]],
];
function FixDemo(t: number, c: DemoCur = GBP) {
  const D = 12500;
  const q = t < 3300 ? 0 : t < 6300 ? 1 : 2;
  const left = q === 0 ? 2 : q === 1 ? 1 : 0;
  const picks: [number, number][] = [[2600, 0], [5600, 0]];
  const owe = ease(seg(t, 6600, 7800)) * 1284;
  const file = t >= 9300;
  return (
    <Window t={t} duration={D}>
      <Sidebar active={q < 2 ? "Fix-it" : "Report"} fix={left} />
      <div className="relative flex-1 rounded-tl-xl border-l border-t border-white/8 bg-[#191716] px-12 pt-9">
        {q < 2 ? (
          <div key={q} style={{ opacity: seg(t, q === 0 ? 0 : 3300, q === 0 ? 300 : 3650) * (1 - seg(t, picks[q]![0] + 400, picks[q]![0] + 700)) }}>
            <div className="flex items-baseline justify-between">
              <h3 className="text-[27px] font-semibold tracking-[-0.03em] text-white">Fix-it</h3>
              <span className="font-mono text-[14px] text-[#ffd541]">{left} left</span>
            </div>
            <div className="mt-6 rounded-xl border border-white/10 bg-[#141211] p-7">
              <p className="text-[24px] font-semibold tracking-[-0.02em] text-white">{QS[q]![0]}</p>
              <p className="mt-2 font-mono text-[14px] text-white/45">{QS[q]![1]} · <span className="underline underline-offset-2">Solscan</span></p>
              <div className="mt-7 grid grid-cols-2 gap-3">
                {QS[q]![2].map((o, i) => {
                  const chosen = i === picks[q]![1] && t >= picks[q]![0];
                  return (
                    <div
                      key={o}
                      className="flex items-center gap-3 rounded-lg border px-4 py-3.5 text-[16px]"
                      style={{ borderColor: chosen ? SEL : "rgba(255,255,255,.12)", background: chosen ? SEL : undefined, color: chosen ? "#fff" : "rgba(255,255,255,.8)" }}
                    >
                      <span className="grid size-6 place-items-center rounded-md border border-current/30 font-mono text-[13px] opacity-70">{i + 1}</span>
                      {o}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ opacity: seg(t, 6300, 6700) }}>
            <p className="font-mono text-[14px] uppercase tracking-[.06em] text-white/45">{c.tax === "uk" ? "Tax year 2025/26 · UK" : c.tax === "us" ? "Tax year 2026 · US" : "2026 · gains and losses"}</p>
            <h3 className="mt-4 font-mono text-[56px] font-[350] leading-none tracking-tighter text-white">
              {c.tax === "pnl" ? "Net gain" : "You owe about"} <span className="text-[#a7e68f]">{money(Math.round(owe), c).replace(/\.00$/, "")}</span>
            </h3>
            <p className="mt-5 text-[18px] text-white/55">All questions answered. The figures are final.</p>
            <div className="mt-8 flex items-center gap-4">
              <span className="flex items-center gap-3 rounded-lg bg-[#e7e5e4] px-6 py-3.5 text-[16px] font-semibold text-[#1c1917]" style={{ boxShadow: t > 8400 && !file ? "0 0 0 4px rgba(231,229,228,.18)" : undefined }}>
                Download report
                <span className="grid size-6 place-items-center rounded-md border border-current/30 text-[13px] font-medium opacity-80">D</span>
              </span>
              {file ? (
                <span className="flex items-center gap-2 rounded-lg border border-white/12 px-4 py-3 font-mono text-[14px] text-white/75" style={{ opacity: seg(t, 9300, 9700) }}>
                  <span className="text-[#a7e68f]">✓</span> writeoff-2025-26.pdf
                </span>
              ) : null}
            </div>
          </div>
        )}
      </div>
      <Cursor
        t={t}
        keys={[[0, 929, 585], [1500, 929, 585], [2400, 473, 291], [5400, 473, 291], [6400, 629, 525], [8100, 385, 280], [10600, 385, 280], [11800, 929, 585]]}
        clicks={[2500, 5500, 9200]}
      />
    </Window>
  );
}

export function AppDemo({ kind, cur = GBP }: { kind: "paste" | "trades" | "fix"; cur?: DemoCur }) {
  if (kind === "paste") return <Shell duration={11000} still={10000} render={PasteDemo} label="Demo: three wallet addresses pasted in, then the import starts" />;
  if (kind === "trades") return <Shell duration={14000} still={9000} render={(t) => TradesDemo(t, cur)} label="Demo: trades stream in and one sale opens to show how it was matched" />;
  return <Shell duration={12500} still={10000} render={(t) => FixDemo(t, cur)} label="Demo: two Fix-it questions answered, then the report is downloaded" />;
}
