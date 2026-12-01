import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { slots } from "@/db/schema";
import { handle, json, ApiError } from "@/lib/http";
import { logChange, requireManager, requireStore, requireUser } from "@/lib/portal";
import { confirmedInSlots } from "@/lib/affected";

const Body = z.object({
  store: z.coerce.number().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  serviceId: z.coerce.number().int().optional(),
  block: z.boolean(),
  confirm: z.boolean().optional(),
});

// Block or unblock a whole day (optionally one service).
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const body = Body.parse(await req.json());
  const store = await requireStore(u, body.store);
  const where = and(
    eq(slots.storeId, store.id),
    eq(slots.date, body.date),
    body.serviceId ? eq(slots.serviceId, body.serviceId) : undefined,
  );
  const daySlots = await db.select({ id: slots.id }).from(slots).where(where);
  if (!daySlots.length) throw new ApiError(404, "There are no slots on that day.");
  const affected = body.block ? await confirmedInSlots(daySlots.map((s) => s.id)) : [];
  if (affected.length && !body.confirm)
    throw new ApiError(409, "Customers are booked that day. Blocking keeps their bookings; call them if they can't come.", {
      code: "affects_bookings",
      affected,
    });
  await db.update(slots).set({ isBlocked: body.block, updatedAt: new Date() }).where(where);
  await logChange(u, store.id, body.block ? "day.blocked" : "day.unblocked", { date: body.date, serviceId: body.serviceId });
  return json({ ok: true, slots: daySlots.length });
});
