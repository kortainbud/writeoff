"use client";
import { BrandMark } from "@/components/brand";
import * as Tooltip from "@radix-ui/react-tooltip";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import Link from "next/link";
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { short } from "@/lib/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 text-[18px] font-semibold tracking-[-0.03em] text-ink", className)}>
      <BrandMark className="h-[22px] w-[22px]" />
      Writeoff
    </span>
  );
}

type Variant = "primary" | "green" | "secondary" | "ghost" | "danger" | "light" | "outline-light";
// LocalCan .lc-btn family: 8px radius, semibold, 4px glow ring on hover.
const RING = "hover:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-stone-100)_12%,transparent)]";
const variants: Record<Variant, string> = {
  primary: `border-transparent bg-[#e7e5e4] text-[#1c1917] font-semibold ${RING}`,
  green: "border-transparent bg-[#a7e68f] text-[#0b1d0b] font-semibold hover:shadow-[0_0_0_4px_#a7e68f4d]",
  secondary: `border-(--lc-outline) text-(--lc-main) font-semibold ${RING}`,
  ghost: "border-transparent font-medium text-(--lc-muted) hover:text-(--lc-main) hover:bg-white/5",
  light: "border-transparent bg-white text-[#1c1917] font-semibold hover:shadow-[0_0_0_4px_rgb(255_255_255/0.18)]",
  "outline-light": "border-white/35 text-white font-semibold hover:shadow-[0_0_0_4px_rgb(255_255_255/0.18)]",
  danger: "border-[#ff6568]/50 text-[#ff6568] font-semibold hover:shadow-[0_0_0_4px_rgb(255_101_104/0.18)]",
};
const BASE = "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg border leading-none tracking-[-0.01em] transition-[box-shadow,background-color,opacity] duration-200 disabled:opacity-45";
const SIZES = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-[15px]", lg: "px-[22px] py-[13px] text-base" };

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean }>(
  function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...rest }, ref) {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cx(BASE, SIZES[size], variants[variant], className)}
        {...rest}
      >
        {loading ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden /> : null}
        {children}
      </button>
    );
  },
);

export function ButtonLink({ href, variant = "secondary", size = "md", className, children }: { href: string; variant?: Variant; size?: "sm" | "md" | "lg"; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cx(BASE, SIZES[size], variants[variant], className)}>
      {children}
    </Link>
  );
}

/**
 * Every figure (§9.5). Tabular numerals; gains/losses coloured AND signed; digits tick in when the
 * value changes; dims while a recalculation is running so a stale figure never looks fresh.
 */
export function Figure({ value, tone = "plain", stale, className }: { value: string; tone?: "plain" | "gain" | "loss" | "auto"; stale?: boolean; className?: string }) {
  const first = useRef(true);
  const [animKey, setAnimKey] = useState(0);
  const prev = useRef(value);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (prev.current !== value) {
      prev.current = value;
      setAnimKey((k) => k + 1);
    }
  }, [value]);
  const resolved = tone === "auto" ? (value.startsWith("+") ? "gain" : value.startsWith("−") ? "loss" : "plain") : tone;
  return (
    <span
      className={cx(
        "num inline-block transition-opacity duration-200",
        resolved === "gain" && "text-gain",
        resolved === "loss" && "text-loss",
        stale && "opacity-60",
        className,
      )}
    >
      {animKey === 0
        ? value
        : [...value].map((ch, i) => (
            <span key={`${animKey}-${i}`} className="tick-in" style={{ animationDelay: `${i * 18}ms` }}>
              {ch}
            </span>
          ))}
    </span>
  );
}

export function Tip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-50 max-w-72 rounded-md border border-line-strong bg-panel-2 px-3 py-2 text-[13px] leading-snug text-ink"
          style={{ boxShadow: "var(--overlay-shadow)" }}
        >
          {content}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** Mono, middle-truncated, copy on click, optional Solscan link (§9.4). */
export function Address({ value, kind = "account", className, head = 4, tail = 4, solscan = true }: { value: string; kind?: "account" | "token" | "tx"; className?: string; head?: number; tail?: number; solscan?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className={cx("inline-flex items-center gap-1 font-mono text-[12.5px] text-quiet", className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          });
        }}
        className="inline-flex items-center gap-1 rounded px-0.5 hover:text-ink"
        aria-label={`Copy ${value}`}
        title={value}
      >
        {short(value, head, tail)}
        {copied ? <Check size={12} className="text-gain" aria-hidden /> : <Copy size={12} className="opacity-50" aria-hidden />}
      </button>
      {solscan ? <SolscanLink kind={kind} id={value} /> : null}
    </span>
  );
}

export function SolscanLink({ kind, id, label }: { kind: "account" | "token" | "tx"; id: string; label?: string }) {
  return (
    <a
      href={`https://solscan.io/${kind}/${id}`}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-0.5 rounded text-faint hover:text-ink"
      aria-label={label ?? "Open on Solscan"}
    >
      {label ? <span className="text-[12px]">{label}</span> : null}
      <ArrowUpRight size={14} aria-hidden />
    </a>
  );
}

/** Flat token mark: the token's image, or its first letter on a neutral disc. */
export function TokenIcon({ symbol, iconUrl, size = 20 }: { symbol: string | null; iconUrl: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (iconUrl && !failed) {
    return <img src={iconUrl} alt="" width={size} height={size} onError={() => setFailed(true)} className="shrink-0 rounded-full bg-panel-2 object-cover" style={{ width: size, height: size }} loading="lazy" />;
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-panel-2 font-medium text-quiet" style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {(symbol ?? "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

export function TokenBadge({ mint, symbol, iconUrl, href, showMint = true, size = 20 }: { mint: string; symbol: string | null; iconUrl: string | null; href?: string; showMint?: boolean; size?: number }) {
  const name = symbol ?? (mint === "SOL" ? "SOL" : "Unknown token");
  const inner = (
    <>
      <TokenIcon symbol={symbol ?? (mint === "SOL" ? "SOL" : null)} iconUrl={iconUrl} size={size} />
      <span className={cx("truncate font-medium", !symbol && mint !== "SOL" && "text-quiet")}>{name}</span>
    </>
  );
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      {href ? (
        <Link href={href} className="inline-flex min-w-0 items-center gap-2 hover:underline hover:decoration-faint hover:underline-offset-4" onClick={(e) => e.stopPropagation()}>
          {inner}
        </Link>
      ) : (
        inner
      )}
      {showMint && mint !== "SOL" ? <Address value={mint} kind="token" solscan={false} head={3} tail={3} className="text-[11.5px] text-faint" /> : null}
    </span>
  );
}

export const RULES: Record<string, { label: string; explain: string }> = {
  same_day: { label: "Same day", explain: "Same-day rule: matched with what you bought that day." },
  thirty_day: { label: "30-day", explain: "30-day rule: you bought this back within 30 days, so this sale is matched to that buy, not your average cost." },
  s104: { label: "Pool", explain: "Pool: matched against the average cost of everything you'd bought before." },
  fifo: { label: "Oldest first", explain: "Matched with your oldest earlier buys first (first in, first out)." },
  lifo: { label: "Newest first", explain: "Matched with your most recent earlier buys first (last in, first out)." },
  hifo: { label: "Highest cost", explain: "Matched with your highest-cost earlier buys first." },
};

export function RuleChip({ rule }: { rule: string }) {
  const r = RULES[rule] ?? { label: rule, explain: rule };
  return (
    <Tip content={r.explain}>
      <span tabIndex={0} className="inline-flex h-5 cursor-help items-center rounded-md border border-line-strong px-1.5 text-[11.5px] text-quiet">
        {r.label}
      </span>
    </Tip>
  );
}

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden className={cx("skeleton block", className)} style={style} />;
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <p className="text-[15px] font-medium text-ink">{title}</p>
      {body ? <p className="max-w-sm text-quiet">{body}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; disabled?: boolean; hint?: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-(--lc-line) bg-black/20 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            "flex h-9 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium transition-colors duration-150",
            value === o.value ? "bg-[#e7e5e4] text-[#1c1917]" : "text-(--lc-muted) hover:text-(--lc-main)",
            o.disabled && "opacity-50 hover:text-quiet",
          )}
        >
          {o.label}
          {o.hint ? <span className="text-[11.5px] text-faint">{o.hint}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** LocalCan .lc-card: sunken stone panel, 12px radius, black mono card tag with a coloured ✲. */
export function Panel({ title, action, children, className, bodyClass, mark }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; mark?: string }) {
  return (
    <section className={cx("lc-card flex min-w-0 flex-col", className)}>
      {title ? (
        <header className="flex min-h-16 items-center justify-between gap-3 px-6 pt-6">
          <h2 className="lc-card-tag">
            <span className="lc-card-tag-mark" style={{ color: mark ?? "var(--color-stone-500)" }}>✲</span>
            {title}
          </h2>
          {action}
        </header>
      ) : null}
      <div className={cx("min-w-0 flex-1", bodyClass ?? "px-6 pb-6")}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, tone, stale, sub, href, loading, visual }: { label: ReactNode; value: string; tone?: "plain" | "gain" | "loss" | "auto"; stale?: boolean; sub?: ReactNode; href?: string; loading?: boolean; visual?: ReactNode }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2"><span className="label-micro">{label}</span>{visual}</span>
      {loading ? <Skeleton className="mt-3 h-7 w-28" /> : <Figure value={value} tone={tone ?? "plain"} stale={stale ?? false} className="mt-3 truncate font-pixel text-[26px] leading-tight sm:text-[30px]" />}
      {sub ? <span className="mt-1 truncate text-[13px] text-(--lc-muted)">{sub}</span> : null}
    </>
  );
  const cls = "lc-card flex min-w-0 flex-col p-6";
  return href ? (
    <Link href={href} className={cx(cls, "transition-colors duration-200 hover:bg-[#211e1c]")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Key hint chip inside a button, the reference's markup (letter drawn from data-key). */
export function KeyChip({ children }: { children: string }) {
  return (
    <kbd
      data-key={children}
      aria-hidden
      className="-my-1 -mr-2 grid size-6 place-items-center rounded-md border-[0.5px] border-current/30 bg-current/6 font-sans text-sm font-medium leading-none opacity-80 before:content-[attr(data-key)] max-sm:hidden"
    />
  );
}

/** A full-width rounded band inside .lc-fill: stone (#292524), dark (neutral-900) or forest. */
export function Band({ tone = "stone", className, children }: { tone?: "stone" | "dark" | "forest"; className?: string; children: ReactNode }) {
  const bg = tone === "forest" ? "lc-scheme-light bg-[#0b1d0b] text-white" : tone === "dark" ? "lc-scheme-light bg-neutral-900 text-white" : "bg-[#292524]";
  return <section className={cx("overflow-hidden rounded-xl", bg, className)}>{children}</section>;
}

/** Numbered section head, as in the reference's "01 Test webhooks…" bands. */
export function SectionHead({ n, title, lead, action }: { n: string; title: ReactNode; lead?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex gap-6 max-sm:gap-4">
      <span className="font-mono text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-[350] leading-[1.05] tracking-tighter text-stone-500">{n}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-[clamp(1.5rem,1.3rem+2.4vw,2.625rem)] font-semibold leading-[1.05] tracking-tighter text-(--lc-main)">{title}</h2>
          {action}
        </div>
        {lead ? <p className="mt-5 max-w-[58ch] text-xl leading-snug text-(--lc-muted) max-sm:text-lg">{lead}</p> : null}
      </div>
    </div>
  );
}

/** Page opener: the reference's section heading cell (.lc-cell + .app-h1 + lead). */
export function PageHead({ title, lead, action, eyebrow }: { title: ReactNode; lead?: ReactNode; action?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="lc-cell flex flex-wrap items-end justify-between gap-6 pb-8 pt-12 max-sm:pb-6 max-sm:pt-8">
      <div className="min-w-0">
        {eyebrow ? <p className="mb-3 font-mono text-xs font-medium uppercase tracking-[.08em] text-stone-500">{eyebrow}</p> : null}
        <h1 className="app-h1">{title}</h1>
        {lead ? <p className="app-lead mt-3 max-w-[60ch]">{lead}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-3">{action}</div> : null}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-md border-[0.5px] border-current/30 bg-current/6 px-1 font-sans text-sm font-medium leading-none opacity-80">{children}</kbd>;
}
