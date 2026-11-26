/**
 * Dev CLI: run a full import into the dev database for one or more wallets.
 *   pnpm --filter @writeoff/worker ingest <address> [<address> ...] [--user <uuid>]
 * Without --user, creates a fresh anonymous Supabase user (dev only).
 */
import { eq } from "drizzle-orm";
import { createHeliusClient, createTokenBucket, SupabaseRawStore } from "@writeoff/chain";
import { createDb, importJobs, users, wallets } from "@writeoff/db";
import { runImport } from "../import";

const args = process.argv.slice(2);
const userFlag = args.indexOf("--user");
const addresses = args.filter((a, i) => !a.startsWith("--") && !(userFlag >= 0 && i === userFlag + 1));
if (!addresses.length) throw new Error("usage: ingest <address...> [--user <uuid>]");

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

const { db, close } = createDb(undefined, { max: 4 });
try {
  let userId = userFlag >= 0 ? args[userFlag + 1] : undefined;
  if (!userId) {
    const res = await fetch(`${env("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), "content-type": "application/json" },
      body: "{}",
    });
    const body = (await res.json()) as { user?: { id: string } };
    if (!body.user) throw new Error("could not create anonymous dev user");
    userId = body.user.id;
    await db.insert(users).values({ id: userId, country: "UK" });
    console.log(`created anonymous dev user ${userId}`);
  }
  for (const address of addresses) {
    await db.insert(wallets).values({ userId, address, source: "pasted" }).onConflictDoNothing();
  }
  const [job] = await db.insert(importJobs).values({ userId }).returning();
  const started = performance.now();
  const result = await runImport(
    {
      db,
      store: new SupabaseRawStore(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY")),
      helius: createHeliusClient({ apiKey: env("HELIUS_API_KEY"), limiter: createTokenBucket(Number(process.env.HELIUS_RPS ?? 50)) }),
      log: console.log,
    },
    job!.id,
  );
  const [final] = await db.select().from(importJobs).where(eq(importJobs.id, job!.id));
  console.log(
    `done in ${((performance.now() - started) / 1000).toFixed(1)}s · status ${final?.status} · ${result.transactions} tx · ${result.trades} trades · ${result.priced} priced · ${result.unknown} unknown`,
  );
  console.log(`stage timings (ms): ${JSON.stringify(result.timingsMs)}`);
  console.log(`UK: ${result.calc.disposals} disposals · ${result.calc.fixitOpen} fix-it questions open`);
  for (const y of result.calc.years) console.log(`  ${y.taxYear}: net £${y.net}${y.estimateLow ? ` · estimate £${y.estimateLow}–£${y.estimateHigh}` : ""}`);
  console.log(`user: ${userId} · job: ${job!.id}`);
} finally {
  await close();
}
