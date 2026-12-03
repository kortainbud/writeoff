/** Example of what the portfolio tracker shows (product page). Labelled as an example; figures are made up. */
const ROWS: { sym: string; color: string; held: string; cost: string; pnl: string; up: boolean; bar: number }[] = [
  { sym: "TOKEN A", color: "#ADEDA5", held: "1.2M", cost: "0.84 SOL", pnl: "+3.12 SOL", up: true, bar: 0.9 },
  { sym: "TOKEN B", color: "#9D8FE6", held: "0", cost: "2.10 SOL", pnl: "+1.06 SOL", up: true, bar: 0.45 },
  { sym: "TOKEN C", color: "#FF9857", held: "48.5K", cost: "1.50 SOL", pnl: "−0.92 SOL", up: false, bar: 0.35 },
  { sym: "TOKEN D", color: "#96E7FE", held: "0", cost: "0.40 SOL", pnl: "−0.40 SOL", up: false, bar: 0.16 },
];

export function TrackerPreview() {
  return (
    <div className="rounded-xl border border-white/12 bg-[#141210] p-5 text-left shadow-2xl" aria-label="Example of the portfolio tracker">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[.08em] text-stone-400">Realised profit · this year</p>
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-stone-400">Example</span>
      </div>
      <p className="mt-2 font-pixel text-[40px] leading-none text-white">+2.86 <span className="text-2xl text-stone-400">SOL</span></p>
      <table className="mt-5 w-full text-[13.5px]">
        <thead>
          <tr className="font-mono text-[10.5px] uppercase tracking-[.06em] text-stone-500">
            <th scope="col" className="pb-2 text-left font-normal">Token</th>
            <th scope="col" className="pb-2 text-right font-normal">Held</th>
            <th scope="col" className="pb-2 text-right font-normal max-sm:hidden">Cost</th>
            <th scope="col" className="pb-2 text-right font-normal">Profit</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.sym} className="border-t border-white/8">
              <td className="py-2.5">
                <span className="flex items-center gap-2 text-white">
                  <span className="size-2 rounded-[2px]" style={{ background: r.color }} aria-hidden />
                  {r.sym}
                </span>
              </td>
              <td className="py-2.5 text-right font-mono text-stone-300">{r.held}</td>
              <td className="py-2.5 text-right font-mono text-stone-300 max-sm:hidden">{r.cost}</td>
              <td className="py-2.5 text-right">
                <span className="inline-flex items-center gap-2">
                  <span className="h-1 w-12 overflow-hidden rounded-full bg-white/8 max-sm:hidden" aria-hidden>
                    <span className="block h-full" style={{ width: `${r.bar * 100}%`, background: r.up ? "#a7e68f" : "#ff8a7a" }} />
                  </span>
                  <span className={`font-mono ${r.up ? "text-[#a7e68f]" : "text-[#ff8a7a]"}`}>{r.pnl}</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
