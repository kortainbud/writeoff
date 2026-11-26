import { and, eq } from "drizzle-orm";
import { AppError } from "@writeoff/shared";
import { importJobs } from "@writeoff/db";
import { ok, requireUser, route } from "@/lib/api";
import { db } from "@/lib/db";

/** Import status for the progress screen (Realtime is the primary channel; this is the fallback). */
export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { userId } = await requireUser(req);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError("NOT_FOUND", "Import not found");
  const [job] = await db.select().from(importJobs).where(and(eq(importJobs.id, id), eq(importJobs.userId, userId)));
  if (!job) throw new AppError("NOT_FOUND", "Import not found");
  return ok({
    id: job.id,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    error: job.status === "failed" ? "The import failed. We'll retry it; you can also start it again." : null,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  });
});
