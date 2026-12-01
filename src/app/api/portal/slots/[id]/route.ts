import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { slots } from "@/db/schema";
import { handle, json, ApiError } from "@/lib/http";
import { logChange, requireManager, requireStore, requireUser } from "@/lib/portal";
import { confirmedInSlots } from "@/lib/affected";

const Body = z.object({
  store: z.coerce.number().optional(),
  isBlocked: z.boolean().optional(),
  capacity: z.coerce.number().int().min(1).max(50).optional(),
  confirm: z.boolean().optional(),
});

// Block / unblock one slot or change its capacity. Never removes a confirmed booking.
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  requireManager(u);
  const body = Body.parse(await req.json());
  const store = await requireStore(u, body.store);
  const id = Number((await ctx.params).id);
  const [slot] = await db.select().from(slots).where(and(eq(slots.id, id), eq(slots.storeId, store.id)));
  if (!slot) throw new ApiError(404, "Slot not found.");
  const affected = await confirmedInSlots([slot.id]);

  if (body.capacity !== undefined && body.capacity < slot.bookedCount)
    throw new ApiError(
      409,
      `${slot.bookedCount} people are booked in this slot. Cancel some bookings before lowering capacity below ${slot.bookedCount}.`,
      { code: "capacity_below_booked", affected },
    );
  if (body.isBlocked && affected.length && !body.confirm)
    throw new ApiError(409, "Customers are booked in this slot. Blocking keeps their bookings; call them if they can't come.", {
      code: "affects_bookings",
      affected,
    });

  const [updated] = await db
    .update(slots)
    .set({
      ...(body.isBlocked !== undefined && { isBlocked: body.isBlocked }),
      ...(body.capacity !== undefined && { capacity: body.capacity }),
      updatedAt: new Date(),
    })
    .where(eq(slots.id, id))
    .returning();
  await logChange(u, store.id, "slot.changed", { slot: id, date: slot.date, isBlocked: body.isBlocked, capacity: body.capacity });
  return json(updated);
});
