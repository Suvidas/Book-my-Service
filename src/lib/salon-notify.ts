import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers, stores } from "@/db/schema";
import { sendSalonNotice } from "./email";
import type { BookingView } from "./booking";

/** Where a salon's booking emails go: the salon's own email, or else its managers' logins. */
async function salonRecipients(storeId: number): Promise<string[]> {
  const [store] = await db.select({ email: stores.email }).from(stores).where(eq(stores.id, storeId));
  if (store?.email?.trim()) return [store.email.trim().toLowerCase()];
  const managers = await db
    .select({ email: salonUsers.email })
    .from(salonUsers)
    .where(and(eq(salonUsers.storeId, storeId), eq(salonUsers.role, "manager")));
  return managers.map((m) => m.email.toLowerCase());
}

/** The Book my Service owner(s) get a copy of every booking change, for every salon. */
async function ownerRecipients(): Promise<string[]> {
  const owners = await db.select({ email: salonUsers.email }).from(salonUsers).where(eq(salonUsers.role, "owner"));
  return owners.map((o) => o.email.toLowerCase());
}

/**
 * Email the salon and the owner about a booking change. When the salon itself cancelled,
 * only the owner is told. Never throws: a failed email must not undo the booking.
 */
export async function notifySalon(
  v: BookingView,
  kind: "new" | "rescheduled" | "cancelled",
  origin: string,
  opts: { previous?: { date: string; time: string }; salonReason?: string | null } = {},
) {
  try {
    const bySalon = opts.salonReason !== undefined;
    const salon = bySalon ? [] : await salonRecipients(v.storeId);
    const owners = (await ownerRecipients()).filter((o) => !salon.includes(o));
    const info = {
      code: v.bookingId,
      salon: v.salon,
      customer: v.name,
      phone: v.phone,
      service: v.service,
      priceLabel: v.priceLabel,
      date: v.date,
      time: v.time,
      portalUrl: `${origin}/portal`,
      previous: opts.previous,
      salonReason: opts.salonReason,
    };
    await Promise.all([
      ...salon.map((addr) => sendSalonNotice(addr, kind, info)),
      ...owners.map((addr) => sendSalonNotice(addr, kind, { ...info, forOwner: true })),
    ]);
  } catch (e) {
    console.error("[email] salon/owner notice failed:", e);
  }
}
