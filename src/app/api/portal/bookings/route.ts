import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { bookings, services, slots } from "@/db/schema";
import { handle, json } from "@/lib/http";
import { requireStore, requireUser } from "@/lib/portal";
import { addDays, hhmm, todayIST } from "@/lib/time";
import { bookingCode, priceLabel } from "@/lib/booking";

// Bookings for one day, or ?range=upcoming for today + the next 13 days.
export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const p = new URL(req.url).searchParams;
  const store = await requireStore(u, p.get("store"));
  const from = p.get("date") ?? todayIST();
  const to = p.get("range") === "upcoming" ? addDays(from, 13) : from;
  const serviceId = Number(p.get("serviceId")) || undefined;
  const rows = await db
    .select({ b: bookings, s: slots, svc: services })
    .from(bookings)
    .innerJoin(slots, eq(bookings.slotId, slots.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(
      and(
        eq(bookings.storeId, store.id),
        gte(slots.date, from),
        lte(slots.date, to),
        serviceId ? eq(bookings.serviceId, serviceId) : undefined,
      ),
    )
    .orderBy(asc(slots.date), asc(slots.startTime), asc(bookings.id));
  // Salons see the customer's name and mobile number only, never the email.
  return json(
    rows.map(({ b, s, svc }) => ({
      id: b.id,
      bookingId: bookingCode(b.id),
      date: s.date,
      time: hhmm(s.startTime),
      endTime: hhmm(s.endTime),
      service: svc.name,
      serviceId: svc.id,
      priceLabel: priceLabel(b.priceInr, svc.priceType),
      name: b.name,
      phone: b.phone,
      status: b.status,
      cancelledBy: b.cancelledBy,
      cancelReason: b.cancelReason,
      createdAt: b.createdAt,
    })),
  );
});
