import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { STALE_MINUTES } from "@writeoff/worker/runner";

/** Public address of this deployment. Fixed by configuration, never taken from the request. */
export function siteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const host = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
  return host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 5290}`;
}

/** Key for the app's calls to its own /api/worker, derived from a secret only the server has. */
const workerKey = () => createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update("writeoff:worker").digest("hex");

export function isWorkerCall(req: Request): boolean {
  const given = Buffer.from(req.headers.get("x-worker-key") ?? "");
  const want = Buffer.from(workerKey());
  return given.length === want.length && timingSafeEqual(given, want);
}

/** Ask the worker function to run a job. Failure is fine: the progress check asks again. */
export async function kick(jobId: string): Promise<void> {
  try {
    const res = await fetch(`${siteUrl()}/api/worker`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-worker-key": workerKey() },
      body: JSON.stringify({ jobId }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error(JSON.stringify({ msg: "worker call refused", jobId, status: res.status }));
  } catch (e) {
    console.error(JSON.stringify({ msg: "worker call failed", jobId, error: e instanceof Error ? e.message : String(e) }));
  }
}

/** True when a job should be moving but isn't: never picked up, or its worker went silent. */
export function isStuck(job: { status: string; createdAt: Date; startedAt: Date | null; heartbeatAt: Date | null }, now = Date.now()): boolean {
  if (job.status === "queued") return now - job.createdAt.getTime() > 8_000;
  if (job.status !== "running") return false;
  return now - (job.heartbeatAt ?? job.startedAt ?? job.createdAt).getTime() > STALE_MINUTES * 60_000;
}
