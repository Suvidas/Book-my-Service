import { eq } from "drizzle-orm";
import { db } from "@/db";
import { changeLog, stores } from "@/db/schema";
import { ApiError } from "./http";
import { canManage, getSessionUser, resolveStoreId, type SessionUser } from "./auth";

export async function requireUser(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw new ApiError(401, "Please log in again.");
  return u;
}

export function requireManager(u: SessionUser) {
  if (!canManage(u)) throw new ApiError(403, "Only the salon manager can do that.");
}

export function requireOwner(u: SessionUser) {
  if (u.role !== "owner") throw new ApiError(403, "Only the owner can do that.");
}

/** Resolve and check the salon a portal request acts on. */
export async function requireStore(u: SessionUser, requested?: string | number | null) {
  const id = resolveStoreId(u, requested);
  if (!id) throw new ApiError(400, "Pick a salon first.");
  const [store] = await db.select().from(stores).where(eq(stores.id, id));
  if (!store) throw new ApiError(404, "Salon not found.");
  return store;
}

export async function logChange(u: SessionUser, storeId: number | null, action: string, details?: unknown) {
  await db.insert(changeLog).values({ userId: u.id, storeId, action, details: details ?? null });
}
