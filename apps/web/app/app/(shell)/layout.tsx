import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { wallets } from "@writeoff/db";
import { AppShell } from "@/components/shell";
import { db } from "@/lib/db";
import { supabaseServer } from "@/lib/supabase/server";

/** App pages need a session (anonymous is fine) and at least one wallet; otherwise onboarding. */
export default async function ShellLayout({ children }: { children: ReactNode }) {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/app/start");
  const [w] = await db.select({ id: wallets.id }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (!w) redirect("/app/start");
  return (
    <Suspense>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
