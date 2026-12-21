"use client";
import { BrandMark } from "@/components/brand";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDown, FileText, LayoutGrid, ListChecks, Menu, Coins, Settings, Rows3, Plus, Receipt, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Address, KeyChip, Tip, cx } from "@/components/ui";
import { WalletSignIn } from "@/components/wallet-signin";
import { useMe, useSummary, useYearParam } from "@/lib/client/hooks";
import { setDisplayCurrency, yearLabel } from "@/lib/format";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutGrid },
  { href: "/app/trades", label: "Trades", icon: Rows3 },
  { href: "/app/tokens", label: "Tokens", icon: Coins },
  { href: "/app/fix", label: "Fix-it", icon: ListChecks },
  { href: "/app/checks", label: "Checks", icon: ShieldCheck },
  { href: "/app/costs", label: "Costs", icon: Receipt },
  { href: "/app/report", label: "Report", icon: FileText },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

/** Keeps ?year= across app routes (§9.2 global URL state). */
export function useAppHref() {
  const sp = useSearchParams();
  const year = sp.get("year");
  return (path: string, extra?: Record<string, string>) => {
    const q = new URLSearchParams(extra);
    if (year && !q.has("year")) q.set("year", year);
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  };
}

function isActive(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const href = useAppHref();
  const router = useRouter();
  const { data: me } = useMe();
  const fixCount = me?.fixitOpen ?? 0;
  const [yearParam] = useYearParam();
  const { data: sumForCurrency } = useSummary(yearParam);
  // Figures are in the current run's currency (GBP for UK rules); set before pages render.
  setDisplayCurrency(sumForCurrency?.currency ?? me?.currency ?? "GBP");

  // Single-key shortcuts shown on the buttons (LocalCan-style key chips): D report, F fix-it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      const k = e.key.toLowerCase();
      if (k === "d") {
        if (pathname.startsWith("/app/report")) document.getElementById("downloads")?.scrollIntoView({ behavior: "smooth" });
        else router.push(href("/app/report"));
      }
      else if (k === "f" && !pathname.startsWith("/app/fix")) router.push(href("/app/fix"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, href, router]);

  return (
    <div className="lc pb-20 lg:pb-0">
      <div className="lc-frame flex min-h-dvh flex-col">
        <TopNav fixCount={fixCount} />
        <ContextBar />
        <main className="lc-stack flex-1">{children}</main>
        <footer className="py-10">
          <div className="lc-cell flex flex-wrap items-center justify-between gap-4">
            <div className="flex select-none items-center gap-1 text-base font-bold tracking-tight text-(--lc-main)">
              <Mark className="-mt-0.5 h-6 w-6" />
              Writeoff
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-(--lc-muted)">
              <Link href="/legal/privacy" className="hover:text-(--lc-main)">Privacy</Link>
              <Link href="/legal/cookies" className="hover:text-(--lc-main)">Cookies</Link>
              <Link href="/legal/terms" className="hover:text-(--lc-main)">Terms</Link>
              <Link href="/legal/not-tax-advice" className="hover:text-(--lc-main)">Not tax advice</Link>
            </div>
            <p className="basis-full font-mono text-xs text-stone-500">Software, not tax advice. Check your return with a qualified adviser.</p>
          </div>
        </footer>
      </div>
      <MobileTabs fixCount={fixCount} />
    </div>
  );
}

/** The wordmark glyph, drawn in currentColor. */
export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return <BrandMark className={className} />;
}

/** Same markup as the landing page's .lc-nav: wordmark, text links, one light button with a key chip. */
function TopNav({ fixCount }: { fixCount: number }) {
  const href = useAppHref();
  const { data: me } = useMe();
  const pathname = usePathname();
  // Always shown, same place on every page. On the report page it jumps to the downloads card instead of reloading.
  const onReport = pathname.startsWith("/app/report");
  return (
    <nav className="lc-nav px-4 backdrop-blur-xl" aria-label="Main">
      <div className="flex items-center justify-between py-3 text-sm [&_a]:no-underline">
        <Link href={href("/app")} aria-label="Writeoff dashboard" className="flex select-none items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2">
          <Mark />
          <span className="text-lg font-bold tracking-tight text-(--lc-main)">Writeoff</span>
        </Link>
        <div className="flex items-center gap-6 max-sm:gap-3">
          <div className="flex items-center gap-6 font-medium text-(--lc-subtle) max-lg:hidden [&_a:hover]:text-(--lc-main)">
            {NAV.map((n) => {
              const active = isActive(pathname, n.href);
              return (
                <Link
                  key={n.href}
                  href={href(n.href)}
                  aria-current={active ? "page" : undefined}
                  className={cx("inline-flex items-center gap-1.5", active && "text-(--lc-main) underline underline-offset-4")}
                >
                  {n.label}
                  {n.href === "/app/fix" && fixCount > 0 ? <span className="num font-mono text-xs text-[#ffd541]">{fixCount}</span> : null}
                </Link>
              );
            })}
          </div>
          {me?.isAnonymous ? <WalletSignIn className="lc-btn lc-btn-outline px-4 py-2 text-sm max-sm:hidden" /> : null}
          <Link href={onReport ? "#downloads" : href("/app/report")} className="lc-btn lc-btn-dark px-4 py-2 text-sm max-sm:px-3">
            Download report <KeyChip>D</KeyChip>
          </Link>
        </div>
      </div>
    </nav>
  );
}

/** What the figures cover: tax year, wallets, rules. Mono row under the nav, like the reference's logo strip caption. */
function ContextBar() {
  const href = useAppHref();
  const [year] = useYearParam();
  const { data: sum } = useSummary(year);
  const { data: me } = useMe();
  const mode = sum?.mode ?? me?.mode ?? "uk";
  const cur = sum?.currency ?? me?.currency ?? "GBP";
  return (
    <div className="lc-cell no-scrollbar flex h-12 items-center gap-2 overflow-x-auto whitespace-nowrap font-mono text-[13px]">
      <YearSwitcher />
      <span className="text-stone-600" aria-hidden>/</span>
      <WalletsMenu />
      <span className="hidden text-stone-600 sm:inline" aria-hidden>/</span>
      <Tip
        content={
          mode === "us"
            ? "Your figures use IRS rules: oldest buys first in each wallet, split into short-term and long-term. Change country in Settings."
            : mode === "pnl"
            ? `Gains and losses in ${cur}, by calendar year. Each sale uses your oldest buys first. These are not tax figures. Change country in Settings.`
            : "Your figures use HMRC's rules for cryptoassets: same day, 30 days, then pooled cost. Change country in Settings."
        }
      >
        <Link href={href("/app/settings")} className="hidden rounded px-1 font-medium text-(--lc-muted) hover:text-(--lc-main) sm:inline">
          {mode === "pnl" ? `Gains and losses · ${cur}` : mode === "us" ? "US tax rules" : "UK tax rules"}
        </Link>
      </Tip>
    </div>
  );
}

function YearSwitcher() {
  const [year, setYear] = useYearParam();
  const { data } = useSummary(year);
  const years = data?.years ?? [];
  const current = year || data?.year || "";
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 font-medium text-(--lc-main) hover:bg-white/5" aria-label="Tax year">
        <span className="text-(--lc-muted)">{data?.mode === "pnl" ? "Year" : "Tax year"}</span>
        <span className="num">{current ? yearLabel(current) : "…"}</span>
        <ChevronDown size={14} className="text-faint" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-50 min-w-44 rounded-[10px] border border-line-strong bg-panel-2 p-1" style={{ boxShadow: "var(--overlay-shadow)" }}>
          {years.length === 0 ? <p className="px-3 py-2 text-[13px] text-quiet">No trades yet</p> : null}
          {years.map((y) => (
            <button
              key={y}
              onClick={() => {
                void setYear(y);
                setOpen(false);
              }}
              className={cx("flex h-8 w-full items-center justify-between rounded-md px-3 text-left text-[13px] hover:bg-panel", y === current ? "text-ink" : "text-quiet")}
            >
              <span className="num">{yearLabel(y)}</span>
              {y === current ? <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="selected" /> : null}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Lists the wallets in the calculation. (Per-wallet filtering isn't offered: UK pooling is across all your wallets.) */
function WalletsMenu() {
  const { data: me } = useMe();
  const n = me?.wallets.length ?? 0;
  return (
    <Popover.Root>
      <Popover.Trigger className="inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 font-medium text-(--lc-main) hover:bg-white/5">
        All wallets <span className="num text-quiet">{n || ""}</span>
        <ChevronDown size={14} className="text-faint" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-50 w-72 rounded-[10px] border border-line-strong bg-panel-2 p-1" style={{ boxShadow: "var(--overlay-shadow)" }}>
          <p className="px-3 pb-1 pt-2 text-[12px] text-faint">Every figure includes all of these</p>
          {me?.wallets.map((w) => (
            <div key={w.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <Address value={w.address} kind="account" />
              <span className="truncate text-[12.5px] text-quiet">{w.label ?? ""}</span>
            </div>
          ))}
          <div className="mt-1 border-t border-line pt-1">
            <Link href="/app/start" className="flex h-8 items-center gap-2 rounded-md px-3 text-[13px] text-quiet hover:bg-panel hover:text-ink">
              <Plus size={14} aria-hidden /> Add wallets
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function MobileTabs({ fixCount }: { fixCount: number }) {
  const pathname = usePathname();
  const href = useAppHref();
  const tabs = [
    { href: "/app", label: "Dashboard", icon: LayoutGrid },
    { href: "/app/fix", label: "Fix-it", icon: ListChecks },
    { href: "/app/report", label: "Report", icon: FileText },
  ];
  const moreActive = ["/app/trades", "/app/tokens", "/app/checks", "/app/costs", "/app/settings"].some((p) => pathname.startsWith(p));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-[#0c0a09]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Main">
      {tabs.map((t) => {
        const active = isActive(pathname, t.href);
        return (
          <Link key={t.href} href={href(t.href)} aria-current={active ? "page" : undefined} className={cx("relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]", active ? "text-ink" : "text-quiet")}>
            <t.icon size={20} strokeWidth={1.5} className={active ? "text-[#a7e68f]" : ""} aria-hidden />
            {t.label}
            {t.href === "/app/fix" && fixCount > 0 ? <span className="num absolute right-[calc(50%-20px)] top-1.5 rounded-full bg-panel-2 px-1 text-[10px] text-warn">{fixCount}</span> : null}
          </Link>
        );
      })}
      <Popover.Root>
        <Popover.Trigger className={cx("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]", moreActive ? "text-ink" : "text-quiet")}>
          <Menu size={20} strokeWidth={1.5} className={moreActive ? "text-[#a7e68f]" : ""} aria-hidden />
          More
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content side="top" align="end" sideOffset={8} className="z-50 w-52 rounded-[10px] border border-line-strong bg-panel-2 p-1" style={{ boxShadow: "var(--overlay-shadow)" }}>
            {[
              { href: "/app/trades", label: "Trades", icon: Rows3 },
              { href: "/app/tokens", label: "Tokens", icon: Coins },
              { href: "/app/checks", label: "Checks", icon: ShieldCheck },
              { href: "/app/costs", label: "Costs", icon: Receipt },
              { href: "/app/settings", label: "Settings", icon: Settings },
            ].map((t) => (
              <Popover.Close asChild key={t.href}>
                <Link href={href(t.href)} className="flex h-11 items-center gap-2.5 rounded-md px-3 text-[14px] text-ink hover:bg-panel">
                  <t.icon size={16} strokeWidth={1.5} aria-hidden /> {t.label}
                </Link>
              </Popover.Close>
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </nav>
  );
}
