/**
 * Small crops of the real UI for "How it works" (§9.3: real UI crops, not icons).
 * Figures are illustrative and labelled as an example.
 */
export function CropPaste() {
  return (
    <div className="panel space-y-1.5 p-3 font-mono text-[12px]" aria-hidden>
      {["7xKp…9fQ2", "4nRb…Lw8D", "Hq3T…a1Vc"].map((a) => (
        <div key={a} className="flex items-center justify-between rounded-md bg-panel-2 px-2.5 py-1.5">
          <span className="text-ink">{a}</span>
          <span className="font-sans text-[11px] text-gain">Valid</span>
        </div>
      ))}
    </div>
  );
}

export function CropImport() {
  const steps = ["Fetching", "Reading trades", "Pricing", "Calculating"];
  return (
    <div className="panel p-3" aria-hidden>
      <div className="mb-3 grid grid-cols-4 gap-1">
        {steps.map((s, i) => (
          <div key={s}>
            <div className={i < 2 ? "h-1 rounded-full bg-accent" : i === 2 ? "h-1 rounded-full bg-accent/40" : "h-1 rounded-full bg-panel-2"} />
            <p className={i <= 2 ? "mt-1.5 text-[10.5px] text-ink" : "mt-1.5 text-[10.5px] text-faint"}>{s}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["18,204", "swaps"],
          ["1,311", "tokens"],
          ["41.2 SOL", "fees"],
        ].map(([v, l]) => (
          <div key={l}>
            <p className="num text-[17px] font-medium">{v}</p>
            <p className="text-[11px] text-quiet">{l}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CropFix() {
  return (
    <div className="panel p-3" aria-hidden>
      <p className="text-[11px] text-quiet">2 things left</p>
      <p className="mt-1 text-[13px] font-medium">Where did this 40 SOL come from?</p>
      <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11.5px]">
        {["Another wallet of mine", "Bought on an exchange", "Payment or income", "An airdrop or gift"].map((c, i) => (
          <span key={c} className={i === 0 ? "rounded-full border border-faint px-2 py-1 text-ink" : "rounded-full border border-line-strong px-2 py-1 text-quiet"}>
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CropDashboard() {
  return (
    <div className="panel w-full p-4" aria-hidden>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[12px] text-quiet">You owe about</p>
          <p className="num mt-1 text-[40px] font-medium leading-none tracking-tight">£2,140</p>
          <p className="mt-2 text-[12px] text-faint">Due 31 Jan 2027 · 2025/26</p>
        </div>
        <span className="rounded-full border border-line-strong px-2 py-0.5 text-[10.5px] text-faint">Example</span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3">
        {[
          ["Realised PnL", "+£11,820", "text-gain"],
          ["Swaps", "18,204", ""],
          ["Priced", "99.6%", ""],
        ].map(([l, v, c]) => (
          <div key={l}>
            <p className="text-[11px] text-quiet">{l}</p>
            <p className={`num text-[15px] font-medium ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      <svg viewBox="0 0 300 70" className="mt-3 h-16 w-full" preserveAspectRatio="none">
        <polyline fill="none" stroke="var(--gain)" strokeWidth="1.5" points="0,60 25,56 50,58 75,44 100,47 125,33 150,36 175,24 200,28 225,17 250,20 275,10 300,8" />
      </svg>
    </div>
  );
}
