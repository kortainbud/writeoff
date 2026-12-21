import { z } from "zod";
import { AppError, isSolanaAddress } from "@writeoff/shared";
import { body, ok, requireUser, route } from "@/lib/api";
import { ownQuote, settle, transferFor } from "@/lib/billing";

type Ctx = { params: Promise<{ id: string }> };
const quote = async (req: Request, ctx: Ctx) => {
  const { userId } = await requireUser(req);
  const { id } = z.object({ id: z.uuid() }).parse(await ctx.params);
  return ownQuote(userId, id);
};

/** Has this payment landed yet? */
export const GET = route<Ctx>(async (req, ctx) => ok({ paid: await settle(await quote(req, ctx)) }));

/** The transfer for a browser wallet to sign. */
export const POST = route<Ctx>(async (req, ctx) => {
  const q = await quote(req, ctx);
  const { payer } = await body(req, z.object({ payer: z.string() }));
  if (!isSolanaAddress(payer)) throw new AppError("WALLET_INVALID", "That isn't a Solana wallet");
  return ok({ transaction: Buffer.from(await transferFor(q, payer)).toString("base64") });
});
