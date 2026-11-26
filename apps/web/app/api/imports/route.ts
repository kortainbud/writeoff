import { eq } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import { wallets } from "@writeoff/db";
import { ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";
import { enqueueImport } from "@/lib/queries";

/** ING-002/003: start (or join) an import for all of the user's wallets. The worker picks it up. */
export const POST = route(async (req) => {
  const { userId } = await requireUser(req);
  const [any] = await db.select({ id: wallets.id }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (!any) throw new AppError("CONFLICT", "Add a wallet first");
  const { jobId, existing } = await enqueueImport(userId);
  return ok({ jobId, existing }, 202);
});
