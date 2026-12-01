import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { bookings, services, slots } from "@/db/schema";
import { bookingCode } from "./booking";
import { hhmm } from "./time";

/** Confirmed bookings in the given slots, as the salon sees them (name + mobile only). */
export async function confirmedInSlots(slotIds: number[]) {
  if (!slotIds.length) return [];
  const rows = await db
    .select({ b: bookings, s: slots, svc: services })
    .from(bookings)
    .innerJoin(slots, eq(bookings.slotId, slots.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(and(inArray(bookings.slotId, slotIds), eq(bookings.status, "confirmed")));
  return rows.map(({ b, s, svc }) => ({
    bookingId: bookingCode(b.id),
    name: b.name,
    phone: b.phone,
    service: svc.name,
    date: s.date,
    time: hhmm(s.startTime),
  }));
}
