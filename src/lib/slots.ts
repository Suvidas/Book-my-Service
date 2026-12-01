import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { services, slots, storeHours } from "@/db/schema";
import { addDays, fromMinutes, toMinutes, todayIST, weekdayOf } from "./time";

export const BOOKING_WINDOW_DAYS = 14;

type DayHours = { open: string; close: string } | null;

export async function loadHours(storeId: number) {
  const rows = await db.select().from(storeHours).where(eq(storeHours.storeId, storeId));
  const weekly = new Map<number, DayHours>();
  const holidays = new Set<string>();
  for (const r of rows) {
    if (r.holidayDate) holidays.add(r.holidayDate);
    else if (r.weekday !== null)
      weekly.set(r.weekday, r.openTime && r.closeTime ? { open: r.openTime, close: r.closeTime } : null);
  }
  return { weekly, holidays };
}

export function hoursOn(
  hours: Awaited<ReturnType<typeof loadHours>>,
  dateStr: string,
): DayHours {
  if (hours.holidays.has(dateStr)) return null;
  return hours.weekly.get(weekdayOf(dateStr)) ?? null;
}

/** Create any missing slots for the next 14 days (or a given range). Existing slots are kept. */
export async function generateSlots(
  storeId: number,
  opts: { serviceId?: number; fromDate?: string; days?: number } = {},
) {
  const from = opts.fromDate ?? todayIST();
  const days = opts.days ?? BOOKING_WINDOW_DAYS;
  const hours = await loadHours(storeId);
  const svcRows = await db
    .select()
    .from(services)
    .where(
      and(
        eq(services.storeId, storeId),
        eq(services.isActive, true),
        opts.serviceId ? eq(services.id, opts.serviceId) : undefined,
      ),
    );

  const rows: (typeof slots.$inferInsert)[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const h = hoursOn(hours, date);
    if (!h) continue;
    const open = toMinutes(h.open);
    const close = toMinutes(h.close);
    for (const s of svcRows) {
      for (let start = open; start + s.durationMin <= close; start += s.durationMin) {
        rows.push({
          storeId,
          serviceId: s.id,
          date,
          startTime: fromMinutes(start),
          endTime: fromMinutes(start + s.durationMin),
          capacity: s.capacityPerSlot,
        });
      }
    }
  }
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(slots).values(rows.slice(i, i + 500)).onConflictDoNothing();
  }
  return rows.length;
}

/**
 * Remove future slots nobody has ever booked (and that the salon hasn't blocked),
 * so they can be regenerated from new hours or durations. Booked slots always stay.
 */
export async function clearFutureEmptySlots(storeId: number, serviceId?: number) {
  await db.delete(slots).where(
    and(
      eq(slots.storeId, storeId),
      serviceId ? eq(slots.serviceId, serviceId) : undefined,
      gte(slots.date, todayIST()),
      eq(slots.bookedCount, 0),
      eq(slots.isBlocked, false),
      sql`NOT EXISTS (SELECT 1 FROM bookings b WHERE b.slot_id = "slots"."id")`,
    ),
  );
}

export async function regenerateSlots(storeId: number, serviceId?: number) {
  await clearFutureEmptySlots(storeId, serviceId);
  return generateSlots(storeId, { serviceId });
}
