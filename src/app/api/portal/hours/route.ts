import { z } from "zod";
import { and, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { slots, storeHours } from "@/db/schema";
import { handle, json, ApiError } from "@/lib/http";
import { logChange, requireManager, requireStore, requireUser } from "@/lib/portal";
import { hoursOn, loadHours, regenerateSlots } from "@/lib/slots";
import { hhmm, isFuture, todayIST, toMinutes } from "@/lib/time";
import { confirmedInSlots } from "@/lib/affected";

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const store = await requireStore(u, new URL(req.url).searchParams.get("store"));
  const h = await loadHours(store.id);
  return json({
    weekly: Array.from({ length: 7 }, (_, wd) => {
      const d = h.weekly.get(wd);
      return { weekday: wd, open: d ? hhmm(d.open) : null, close: d ? hhmm(d.close) : null };
    }),
    holidays: [...h.holidays].filter((d) => d >= todayIST()).sort(),
  });
});

const Time = z.string().regex(/^\d{2}:\d{2}$/);
const Body = z.object({
  store: z.coerce.number().optional(),
  weekly: z
    .array(z.object({ weekday: z.number().int().min(0).max(6), open: Time.nullable(), close: Time.nullable() }))
    .length(7),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60),
  confirm: z.boolean().optional(),
});

export const PUT = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const body = Body.parse(await req.json());
  const store = await requireStore(u, body.store);
  for (const d of body.weekly)
    if (d.open && d.close && toMinutes(d.close) <= toMinutes(d.open))
      throw new ApiError(400, "Closing time must be after opening time.");

  const newHours = {
    weekly: new Map(body.weekly.map((d) => [d.weekday, d.open && d.close ? { open: d.open, close: d.close } : null])),
    holidays: new Set(body.holidays),
  };
  const outside = (date: string, start: string, end: string) => {
    const h = hoursOn(newHours, date);
    return !h || toMinutes(start) < toMinutes(h.open) || toMinutes(end) > toMinutes(h.close);
  };

  // Future slots that would fall outside the new hours, and who is booked in them.
  const future = await db.select().from(slots).where(and(eq(slots.storeId, store.id), gte(slots.date, todayIST())));
  const outsideSlots = future.filter((s) => isFuture(s.date, s.startTime) && outside(s.date, s.startTime, s.endTime));
  const affected = await confirmedInSlots(outsideSlots.map((s) => s.id));
  if (affected.length && !body.confirm) {
    throw new ApiError(409, "Some customers are booked outside the new hours. Their bookings stay; call them if they can't come.", {
      code: "affects_bookings",
      affected,
    });
  }

  await db.delete(storeHours).where(eq(storeHours.storeId, store.id));
  await db.insert(storeHours).values([
    ...body.weekly.map((d) => ({ storeId: store.id, weekday: d.weekday, openTime: d.open, closeTime: d.close })),
    ...body.holidays.map((h) => ({ storeId: store.id, holidayDate: h })),
  ]);
  await regenerateSlots(store.id);
  // Slots that remain only because people are booked in them take no new bookings.
  const remaining = await db
    .select({ id: slots.id })
    .from(slots)
    .where(inArray(slots.id, outsideSlots.length ? outsideSlots.map((s) => s.id) : [-1]));
  if (remaining.length) await db.update(slots).set({ isBlocked: true }).where(inArray(slots.id, remaining.map((r) => r.id)));
  await logChange(u, store.id, "hours.changed", { weekly: body.weekly, holidays: body.holidays });
  return json({ ok: true, keptBookings: affected.length });
});
