import { createClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AppError, isSolanaAddress } from "@writeoff/shared";
import { wallets } from "@writeoff/db";
import { body, ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueueImport } from "@/lib/queries";

/**
 * AUTH-001, after Sign in with Solana: record the signed wallet as verified, carry over the wallets the
 * visitor checked before signing in (declared, not verified), and start an import.
 *
 * The signed address is trusted only if it appears in the user's Web3 identity, which Supabase Auth
 * creates after verifying the signature. We don't depend on a particular identity_data field name
 * (not documented): the address must occur in that identity's data or id.
 */
const LIMIT = 50;
const Claim = z.object({
  address: z.string().refine(isSolanaAddress, "Not a Solana address"),
  carryOver: z.array(z.string()).max(LIMIT).default([]),
});

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

export const POST = route(async (req) => {
  const { userId, isAnonymous } = await requireUser(req);
  if (isAnonymous) throw new AppError("UNAUTHENTICATED", "Sign in with your wallet first");
  const { address, carryOver } = await body(req, Claim);

  const { data, error } = await admin().auth.admin.getUserById(userId);
  if (error || !data.user) throw new AppError("UNAUTHENTICATED", "Sign in with your wallet first");
  const verified = (data.user.identities ?? []).some(
    (i) => i.provider.startsWith("web3") && (JSON.stringify(i.identity_data ?? {}).includes(address) || i.id.includes(address)),
  );
  if (!verified) throw new AppError("FORBIDDEN", "That wallet isn't the one you signed in with");

  const existing = await db.select({ address: wallets.address }).from(wallets).where(eq(wallets.userId, userId));
  const known = new Set(existing.map((w) => w.address));
  await db
    .insert(wallets)
    .values({ userId, address, source: "siws", verifiedOwner: true })
    .onConflictDoUpdate({ target: [wallets.userId, wallets.address], set: { verifiedOwner: true, source: "siws" } });
  known.add(address);

  const declared = [...new Set(carryOver.filter((a) => isSolanaAddress(a) && !known.has(a)))].slice(0, Math.max(0, LIMIT - known.size));
  if (declared.length) await db.insert(wallets).values(declared.map((a) => ({ userId, address: a, source: "pasted" as const }))).onConflictDoNothing();

  const { jobId } = await enqueueImport(userId);
  return ok({ jobId, verified: address, declared: declared.length });
});
