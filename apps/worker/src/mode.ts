/** Re-exported from @writeoff/shared so the web app and worker agree on each user's mode. */
import { eq } from "drizzle-orm";
import { users, type createDb } from "@writeoff/db";
import { modeFor, type CalcMode } from "@writeoff/shared";

export { UK_MODE, modeFor, type CalcMode } from "@writeoff/shared";

type Db = ReturnType<typeof createDb>["db"];

export async function calcModeFor(db: Db, userId: string): Promise<CalcMode> {
  const [u] = await db.select({ country: users.country, displayCurrency: users.displayCurrency }).from(users).where(eq(users.id, userId));
  return modeFor(u?.country, u?.displayCurrency);
}
