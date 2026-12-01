import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { handle, json, ApiError, originOf } from "@/lib/http";
import { logChange, requireManager, requireStore, requireUser } from "@/lib/portal";
import { cancelBooking, emailInfo, getBookingView, setEmailStatus } from "@/lib/booking";
import { sendCancellation } from "@/lib/email";
import { notifySalon } from "@/lib/salon-notify";

const Body = z.object({
  action: z.enum(["completed", "no_show", "cancel"]),
  reason: z.string().trim().max(200).optional(),
  store: z.coerce.number().optional(),
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const body = Body.parse(await req.json());
  const store = await requireStore(u, body.store);
  const id = Number((await ctx.params).id);
  const v = await getBookingView(id);
  if (!v || v.storeId !== store.id) throw new ApiError(404, "Booking not found.");

  if (body.action === "cancel") {
    requireManager(u);
    if (!body.reason) throw new ApiError(400, "Add a short reason for the customer.");
    const updated = await cancelBooking(v, "salon", body.reason);
    const origin = originOf(req);
    const [status] = await Promise.all([
      sendCancellation(emailInfo(updated, origin), true, body.reason),
      notifySalon(updated, "cancelled", origin, { salonReason: body.reason }),
    ]);
    await setEmailStatus(updated.id, status);
    await logChange(u, store.id, "booking.cancelled", { booking: v.bookingId, reason: body.reason });
    return json({ ok: true, status: "cancelled" });
  }

  if (v.status !== "confirmed" && v.status !== "completed" && v.status !== "no_show")
    throw new ApiError(409, "This booking is cancelled.");
  await db
    .update(bookings)
    .set({ status: body.action, updatedAt: new Date() })
    .where(and(eq(bookings.id, id), eq(bookings.storeId, store.id)));
  await logChange(u, store.id, `booking.${body.action}`, { booking: v.bookingId });
  return json({ ok: true, status: body.action });
});
