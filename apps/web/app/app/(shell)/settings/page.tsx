"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Address, Button, ButtonLink, PageHead, Skeleton } from "@/components/ui";
import { CountrySelect, currencyOf, modeNote } from "@/components/country-select";
import { WalletSignIn } from "@/components/wallet-signin";
import { api, ApiError } from "@/lib/client/api";
import { useInvalidateCalc, useMe } from "@/lib/client/hooks";
import type { Wallet } from "@/lib/client/types";
import { short } from "@/lib/format";

/** Settings (UI-SET): wallets and labels, country, brought-forward losses, delete everything. */
export default function Settings() {
  const { data: me, isLoading } = useMe();
  if (isLoading || !me) return <div aria-busy><PageHead title="Settings" lead="Loading…" /><section className="lc-cell py-14"><Skeleton className="h-48" /></section></div>;
  return (
    <>
      <PageHead title="Settings" lead="Your wallets, the tax rules we apply, and your data." />

      <Group title="Wallets" body="Every figure includes all of these. Labels are just for you." action={<ButtonLink href="/app/start" variant="secondary" size="sm"><Plus size={14} aria-hidden /> Add wallets</ButtonLink>}>
        <ul className="divide-y divide-(--lc-line)">
          {me.wallets.map((w) => <WalletRow key={w.id} w={w} only={me.wallets.length === 1} />)}
        </ul>
      </Group>

      <Group title="Tax" body="The rules, year and currency we use, and anything carried in from earlier years.">
        <div className="flex flex-col divide-y divide-(--lc-line)">
          <div className="py-5"><CountryRow initial={me.countryCode} /></div>
          {me.mode === "uk" ? <div className="py-5"><BfLosses initial={me.bfLossesGbp} /></div> : null}
        </div>
      </Group>

      <Group title="Account" body="Sign in with your wallet to save, share and download.">
        {me.isAnonymous ? (
          <div className="flex flex-col items-start gap-4 py-5">
            <p className="text-base text-(--lc-subtle)">You&apos;re not signed in. Checking wallets is free, but to keep these figures and download your report, sign in with the wallet you trade from. The wallets you&apos;ve added come with you.</p>
            <WalletSignIn />
          </div>
        ) : (
          <p className="py-5 text-base text-(--lc-subtle)">Signed in with your wallet.</p>
        )}
      </Group>

      <Group title="Danger zone" body="Permanent. There is no undo.">
        <DeleteAll />
      </Group>
    </>
  );
}

/** A settings group in the reference's FAQ layout: title left, rows right. */
function Group({ title, body, action, children }: { title: string; body: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="lc-cell py-10 max-sm:py-8">
      <div className="grid grid-cols-[0.8fr_1.4fr] gap-12 max-lg:grid-cols-1 max-lg:gap-6">
        <div>
          <h2 className="app-h2">{title}</h2>
          <p className="mt-2 max-w-[36ch] text-[14px] leading-relaxed text-(--lc-muted)">{body}</p>
          {action ? <div className="mt-5">{action}</div> : null}
        </div>
        <div className="border-t border-(--lc-line)">{children}</div>
      </div>
    </section>
  );
}

function WalletRow({ w, only }: { w: Wallet; only: boolean }) {
  const invalidate = useInvalidateCalc();
  const [label, setLabel] = useState(w.label ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  async function save() {
    if ((w.label ?? "") === label.trim()) return;
    setState("saving");
    try {
      await api(`/api/wallets/${w.id}`, { method: "PATCH", json: { label } });
      setState("saved");
      invalidate();
      setTimeout(() => setState("idle"), 1200);
    } catch {
      setState("error");
    }
  }
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <Address value={w.address} head={6} tail={6} />
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`label-${w.id}`}>Label for {short(w.address)}</label>
        <input
          id={`label-${w.id}`}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          maxLength={40}
          placeholder="Add a label, e.g. Axiom main"
          className="lc-input w-full sm:w-60"
        />
        <span className="w-12 text-[12px] text-faint" aria-live="polite">{state === "saving" ? "Saving" : state === "saved" ? "Saved" : state === "error" ? <span className="text-loss">Failed</span> : ""}</span>
        <RemoveWallet w={w} disabled={only} />
      </div>
    </li>
  );
}

function RemoveWallet({ w, disabled }: { w: Wallet; disabled: boolean }) {
  const invalidate = useInvalidateCalc();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled} title={disabled ? "You need at least one wallet" : undefined}>Remove</Button>
      </Dialog.Trigger>
      <Modal title={`Remove ${short(w.address)}?`}>
        <p className="text-quiet">Its trades leave your figures and we recalculate everything. Transfers to and from it will show up as questions again.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Dialog.Close asChild><Button>Keep it</Button></Dialog.Close>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await api(`/api/wallets/${w.id}`, { method: "DELETE" });
              invalidate();
              setOpen(false);
              setBusy(false);
            }}
          >
            Remove and recalculate
          </Button>
        </div>
      </Modal>
    </Dialog.Root>
  );
}

function CountryRow({ initial }: { initial: string }) {
  const invalidate = useInvalidateCalc();
  const [cc, setCc] = useState(initial);
  useEffect(() => setCc(initial), [initial]);
  const [state, setState] = useState("");
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <label htmlFor="country" className="text-lg font-medium text-(--lc-main)">Country</label>
        <p className="max-w-[46ch] text-sm text-(--lc-muted)">{modeNote(cc)}</p>
      </div>
      <div className="flex items-center gap-2">
        <CountrySelect value={cc} onChange={setCc} />
        <Button
          size="sm"
          disabled={cc === initial}
          onClick={async () => {
            setState("Saving");
            try {
              await api("/api/me", { method: "PATCH", json: { countryCode: cc, currency: currencyOf(cc) } });
              setState("Saved, recalculating");
              invalidate();
            } catch (e) {
              setState(e instanceof ApiError ? e.message : "Failed");
            }
          }}
        >
          Save
        </Button>
      </div>
      {state ? <p className="basis-full text-right text-[12px] text-faint" aria-live="polite">{state}</p> : null}
    </div>
  );
}

function BfLosses({ initial }: { initial: string | null }) {
  const invalidate = useInvalidateCalc();
  const [v, setV] = useState(initial ? initial.replace(/\.?0+$/, "") : "");
  useEffect(() => setV(initial ? initial.replace(/\.?0+$/, "") : ""), [initial]);
  const [state, setState] = useState<string>("");
  const valid = v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <label htmlFor="bf" className="text-lg font-medium text-(--lc-main)">Losses from earlier years</label>
        <p className="max-w-[46ch] text-sm text-(--lc-muted)">Capital losses you reported to HMRC before and haven&apos;t used yet. They lower the estimate.</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500">£</span>
          <input id="bf" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ""))} aria-invalid={!valid} placeholder="0" className="num lc-input w-40 pl-7 text-right" />
        </div>
        <Button
          size="sm"
          disabled={!valid || v === (initial ? initial.replace(/\.?0+$/, "") : "")}
          onClick={async () => {
            setState("Saving");
            try {
              await api("/api/me", { method: "PATCH", json: { bfLossesGbp: v } });
              setState("Saved, recalculating");
              invalidate();
            } catch (e) {
              setState(e instanceof ApiError ? e.message : "Failed");
            }
          }}
        >
          Save
        </Button>
      </div>
      {state ? <p className="basis-full text-right text-[12px] text-faint" aria-live="polite">{state}</p> : null}
    </div>
  );
}

function DeleteAll() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="py-5">
      <p className="text-lg font-medium text-(--lc-main)">Delete everything</p>
      <p className="mt-1 text-sm text-(--lc-muted)">Removes your wallets, trades, calculations and answers. This can&apos;t be undone.</p>
      <Dialog.Root onOpenChange={() => { setTyped(""); setError(null); }}>
        <Dialog.Trigger asChild><Button variant="danger" className="mt-4">Delete my data</Button></Dialog.Trigger>
        <Modal title="Delete all your data?">
          <p className="text-quiet">Type <span className="font-mono text-ink">delete</span> to confirm.</p>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus aria-label="Type delete to confirm" className="lc-input mt-3 w-full font-mono" />
          {error ? <p role="alert" className="mt-2 text-[13px] text-loss">{error}</p> : null}
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close asChild><Button>Cancel</Button></Dialog.Close>
            <Button
              variant="danger"
              disabled={typed !== "delete"}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api("/api/me", { method: "DELETE", json: { confirm: "delete" } });
                  router.replace("/");
                } catch (e) {
                  setError(e instanceof ApiError ? e.message : "That didn't work. Try again.");
                  setBusy(false);
                }
              }}
            >
              Delete everything
            </Button>
          </div>
        </Modal>
      </Dialog.Root>
    </section>
  );
}

function Modal({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fade-in fixed inset-0 z-50 bg-black/60" />
      <Dialog.Content className="fade-in fixed left-1/2 top-1/2 z-50 w-[calc(100vw-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-white/10 bg-neutral-900 p-6 shadow-[0_20px_60px_rgba(0,0,0,.5)]">
        <Dialog.Title className="text-xl font-semibold tracking-tight text-(--lc-main)">{title}</Dialog.Title>
        <Dialog.Description asChild><div className="mt-2 text-[14px]">{children}</div></Dialog.Description>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
