import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { stores } from "@/db/schema";
import { handle, json } from "@/lib/http";
import { requireUser } from "@/lib/portal";

export const GET = handle(async () => {
  const u = await requireUser();
  const list =
    u.role === "owner"
      ? await db.select({ id: stores.id, name: stores.name, isDemo: stores.isDemo }).from(stores).orderBy(asc(stores.name))
      : await db.select({ id: stores.id, name: stores.name, isDemo: stores.isDemo }).from(stores).where(eq(stores.id, u.storeId!));
  return json({ user: u, stores: list });
});
