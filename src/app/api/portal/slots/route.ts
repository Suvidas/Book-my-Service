import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { services, slots } from "@/db/schema";
import { handle, json } from "@/lib/http";
import { requireStore, requireUser } from "@/lib/portal";
import { hhmm, todayIST } from "@/lib/time";

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const p = new URL(req.url).searchParams;
  const store = await requireStore(u, p.get("store"));
  const date = p.get("date") ?? todayIST();
  const serviceId = Number(p.get("serviceId")) || undefined;
  const rows = await db
    .select({ s: slots, svc: services })
    .from(slots)
    .innerJoin(services, eq(slots.serviceId, services.id))
    .where(and(eq(slots.storeId, store.id), eq(slots.date, date), serviceId ? eq(slots.serviceId, serviceId) : undefined))
    .orderBy(asc(services.sortOrder), asc(services.id), asc(slots.startTime));
  return json(
    rows.map(({ s, svc }) => ({
      id: s.id,
      serviceId: svc.id,
      service: svc.name,
      date: s.date,
      time: hhmm(s.startTime),
      endTime: hhmm(s.endTime),
      capacity: s.capacity,
      booked: s.bookedCount,
      isBlocked: s.isBlocked,
    })),
  );
});
