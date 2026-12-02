import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError, type ErrorCode } from "@writeoff/shared";
import { users } from "@writeoff/db";
import { db } from "./db";
import { supabaseServer } from "./supabase/server";

/** API conventions (BLUEPRINT §10.1): JSON, error envelope with a request id. */

const STATUS: Partial<Record<ErrorCode, number>> = {
  WALLET_INVALID: 400,
  WALLET_IS_MINT: 400,
  WALLET_LIMIT: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  NOT_ENTITLED: 402,
};

/** Normalise a numeric column ("0.000000000000000000" → "0", "12.500" → "12.5"). */
export function dec(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  return v.includes(".") ? v.replace(/\.?0+$/, "") || "0" : v;
}

/** JSON with bigint → string (amounts are strings on the wire). */
export function ok(data: unknown, status = 200) {
  return new NextResponse(JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export function route<Ctx = unknown>(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx) => {
    const requestId = crypto.randomUUID();
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof AppError) {
        return ok({ error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}), requestId } }, STATUS[err.code] ?? 500);
      }
      if (err instanceof ZodError) {
        return ok({ error: { code: "WALLET_INVALID", message: "Invalid request", details: { issues: err.issues }, requestId } }, 400);
      }
      console.error(JSON.stringify({ requestId, error: err instanceof Error ? err.message : String(err) }));
      return ok({ error: { code: "INTERNAL", message: "Something went wrong", requestId } }, 500);
    }
  };
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  return schema.parse(await req.json().catch(() => ({})));
}

export interface SessionUser {
  userId: string;
  isAnonymous: boolean;
}

/**
 * The signed-in (or anonymous) user. Never trust a user id from the client: it comes from the
 * verified Supabase session only. Ensures the app's `users` row exists.
 */
const KNOWN_USERS = new Set<string>();

export async function requireUser(req?: Request): Promise<SessionUser> {
  const supabase = await supabaseServer();
  // Cookie session (browser) or an explicit bearer token (API clients); both verified by Supabase.
  const bearer = req?.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const { data } = bearer ? await supabase.auth.getClaims(bearer) : await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) throw new AppError("UNAUTHENTICATED", "Sign in or start a preview first");
  // Make sure the profile row exists, once per user per server instance (saves a DB round trip
  // on every request after the first).
  if (!KNOWN_USERS.has(claims.sub)) {
    await db.insert(users).values({ id: claims.sub }).onConflictDoNothing();
    KNOWN_USERS.add(claims.sub);
  }
  return { userId: claims.sub, isAnonymous: claims.is_anonymous === true };
}
