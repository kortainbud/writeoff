/**
 * Dev CLI: list or answer fix-it items for a user.
 *   pnpm --filter @writeoff/worker fixit <userId>                         # list open items
 *   pnpm --filter @writeoff/worker fixit <userId> --answer <itemId> <choiceId>
 */
import { and, desc, eq } from "drizzle-orm";
import { SupabaseRawStore } from "@writeoff/chain";
import { createDb, fixitItems, yearSummaries, calcRuns } from "@writeoff/db";
import { answerFixit } from "../answer";

const [userId, flag, itemId, choiceId] = process.argv.slice(2);
if (!userId) throw new Error("usage: fixit <userId> [--answer <itemId> <choiceId>]");
const { db, close } = createDb(undefined, { max: 4 });
try {
  if (flag === "--answer" && itemId && choiceId) {
    const store = new SupabaseRawStore(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.SUPABASE_SECRET_KEY ?? "");
    const t0 = performance.now();
    const out = await answerFixit({ db, store }, userId, itemId, choiceId);
    console.log(`answered in ${((performance.now() - t0) / 1000).toFixed(1)}s → ${out.kind}`);
    if (out.kind === "recalculated") for (const y of out.calc.years) console.log(`  ${y.taxYear}: net £${y.net} · ${out.calc.fixitOpen} questions open`);
    else console.log(`  linked ${out.address.slice(0, 4)}…; run an import to pull its history`);
  } else {
    const items = await db
      .select()
      .from(fixitItems)
      .where(and(eq(fixitItems.userId, userId), eq(fixitItems.status, "open")));
    items.sort((a, b) => ((b.payload as { count: number }).count ?? 0) - ((a.payload as { count: number }).count ?? 0));
    console.log(`${items.length} open fix-it items`);
    for (const i of items.slice(0, 8)) {
      const p = i.payload as { count: number; question: string; counterparty?: string; choices: { id: string }[] };
      console.log(`  ${i.id.slice(0, 8)} · ${i.kind} ×${p.count} · ${p.counterparty ? p.counterparty.slice(0, 4) + "… · " : ""}${p.question} [${p.choices.map((c) => c.id).join(" | ")}]`);
    }
    const [run] = await db.select().from(calcRuns).where(and(eq(calcRuns.userId, userId), eq(calcRuns.isCurrent, true))).orderBy(desc(calcRuns.createdAt));
    if (run) for (const y of await db.select().from(yearSummaries).where(eq(yearSummaries.calcRunId, run.id))) console.log(`  ${y.taxYear}: net £${Number(y.netGbp).toFixed(2)}`);
  }
} finally {
  await close();
}
