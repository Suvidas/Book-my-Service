import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers, stores } from "@/db/schema";
import { sendSalonNotice } from "./email";
import type { BookingView } from "./booking";

/** Where a salon's booking emails go: the salon's own email, or else its managers' logins. */
async function salonRecipients(storeId: number): Promise<string[]> {
  const [store] = await db.select({ email: stores.email }).from(stores).where(eq(stores.id, storeId));
  if (store?.email?.trim()) return [store.email.trim()];
  const managers = await db
    .select({ email: salonUsers.email })
    .from(salonUsers)
    .where(and(eq(salonUsers.storeId, storeId), eq(salonUsers.role, "manager")));
  return managers.map((m) => m.email);
}

/** Email the salon about a booking change. Never throws: a failed email must not undo the booking. */
export async function notifySalon(
  v: BookingView,
  kind: "new" | "rescheduled" | "cancelled",
  origin: string,
  previous?: { date: string; time: string },
) {
  try {
    const to = await salonRecipients(v.storeId);
    await Promise.all(
      to.map((addr) =>
        sendSalonNotice(addr, kind, {
          code: v.bookingId,
          salon: v.salon,
          customer: v.name,
          phone: v.phone,
          service: v.service,
          priceLabel: v.priceLabel,
          date: v.date,
          time: v.time,
          portalUrl: `${origin}/portal`,
          previous,
        }),
      ),
    );
  } catch (e) {
    console.error("[email] salon notice failed:", e);
  }
}
