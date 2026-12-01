import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, services, slots, stores } from "@/db/schema";
import { ApiError } from "./http";
import { hhmm, isFuture, minutesUntil } from "./time";
import type { BookingEmailInfo } from "./email";

export const CHANGE_CUTOFF_MIN = 120;

export const bookingCode = (id: number) => `BK-${id}`;

export function parseBookingCode(code: string): number | null {
  const m = code.trim().toUpperCase().match(/^(?:BK-?)?(\d{1,10})$/);
  return m ? Number(m[1]) : null;
}

/** Keep the last 10 digits, so "+91 98765 43210" and "9876543210" match. */
export function normalizePhone(p: string) {
  return p.replace(/\D/g, "").slice(-10);
}

export const priceLabel = (price: number, type: string) =>
  `${type === "from" ? "from " : ""}₹${price.toLocaleString("en-IN")}`;

export async function getBookingView(id: number) {
  const [row] = await db
    .select({
      booking: bookings,
      slot: slots,
      service: services,
      store: stores,
    })
    .from(bookings)
    .innerJoin(slots, eq(bookings.slotId, slots.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .innerJoin(stores, eq(bookings.storeId, stores.id))
    .where(eq(bookings.id, id));
  if (!row) return null;
  const { booking, slot, service, store } = row;
  return {
    bookingId: bookingCode(booking.id),
    id: booking.id,
    status: booking.status,
    name: booking.name,
    phone: booking.phone,
    email: booking.email,
    salon: store.name,
    storeId: store.id,
    address: store.address,
    salonPhone: store.phone,
    service: service.name,
    serviceId: service.id,
    durationMin: service.durationMin,
    priceInr: booking.priceInr,
    priceLabel: priceLabel(booking.priceInr, service.priceType),
    slotId: slot.id,
    date: slot.date,
    time: hhmm(slot.startTime),
    endTime: hhmm(slot.endTime),
    canChange: booking.status === "confirmed" && minutesUntil(slot.date, slot.startTime) >= CHANGE_CUTOFF_MIN,
    emailStatus: booking.emailStatus,
  };
}

export type BookingView = NonNullable<Awaited<ReturnType<typeof getBookingView>>>;

export function emailInfo(v: BookingView, origin: string): BookingEmailInfo {
  return {
    to: v.email,
    name: v.name,
    code: v.bookingId,
    salon: v.salon,
    address: v.address,
    service: v.service,
    priceLabel: v.priceLabel,
    date: v.date,
    time: v.time,
    manageUrl: `${origin}/manage?id=${v.bookingId}`,
  };
}

/** Customer-facing view (no internal ids beyond what the UI needs, no email). */
export function publicView(v: BookingView) {
  const { email: _e, emailStatus: _s, ...rest } = v;
  void _e;
  void _s;
  return rest;
}

/** Take one place in a slot. Returns false when the slot is full, blocked or past. */
async function takePlace(tx: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0], slotId: number) {
  const res = await tx
    .update(slots)
    .set({ bookedCount: sql`${slots.bookedCount} + 1`, updatedAt: new Date() })
    .where(and(eq(slots.id, slotId), sql`${slots.bookedCount} < ${slots.capacity}`, eq(slots.isBlocked, false)))
    .returning({ id: slots.id });
  return res.length === 1;
}

async function freePlace(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], slotId: number) {
  await tx
    .update(slots)
    .set({ bookedCount: sql`GREATEST(${slots.bookedCount} - 1, 0)`, updatedAt: new Date() })
    .where(eq(slots.id, slotId));
}

export async function createBooking(input: { slotId: number; name: string; phone: string; email: string }) {
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ slot: slots, service: services, store: stores })
      .from(slots)
      .innerJoin(services, eq(slots.serviceId, services.id))
      .innerJoin(stores, eq(slots.storeId, stores.id))
      .where(eq(slots.id, input.slotId))
      .for("update", { of: slots });
    if (!row || !row.service.isActive || !row.store.isActive) throw new ApiError(404, "That time slot doesn't exist.");
    if (!isFuture(row.slot.date, row.slot.startTime))
      throw new ApiError(409, "That time has already passed. Please pick another.", { code: "slot_past" });
    if (!(await takePlace(tx, row.slot.id)))
      throw new ApiError(409, "Sorry, that time just filled up. Please pick another.", { code: "slot_full" });
    const [b] = await tx
      .insert(bookings)
      .values({
        slotId: row.slot.id,
        storeId: row.store.id,
        serviceId: row.service.id,
        name: input.name.trim(),
        phone: normalizePhone(input.phone),
        email: input.email.trim().toLowerCase(),
        priceInr: row.service.priceInr,
      })
      .returning({ id: bookings.id });
    return b.id;
  });
  return (await getBookingView(id))!;
}

/** Look up a booking by code + mobile number (the customer's only credential). */
export async function findCustomerBooking(code: string, phone: string) {
  const id = parseBookingCode(code);
  if (!id) throw new ApiError(404, "We couldn't find that booking ID.");
  const v = await getBookingView(id);
  if (!v) throw new ApiError(404, "We couldn't find that booking ID.");
  if (normalizePhone(phone) !== v.phone || normalizePhone(phone).length !== 10)
    throw new ApiError(403, "That mobile number doesn't match this booking.");
  return v;
}

function assertChangeable(v: BookingView) {
  if (v.status !== "confirmed") throw new ApiError(409, `This booking is already ${v.status.replace("_", "-")}.`);
  if (!v.canChange)
    throw new ApiError(422, `Changes close 2 hours before the booking. Please call the salon${v.salonPhone ? ` on ${v.salonPhone}` : ""}.`, {
      code: "cutoff",
    });
}

export async function rescheduleBooking(v: BookingView, newSlotId: number) {
  assertChangeable(v);
  if (newSlotId === v.slotId) throw new ApiError(400, "That's the time you already have.");
  await db.transaction(async (tx) => {
    // Lock both slots in id order so two reschedules can't deadlock.
    const ids = [v.slotId, newSlotId].sort((a, b) => a - b);
    await tx.select({ id: slots.id }).from(slots).where(sql`${slots.id} IN (${ids[0]}, ${ids[1]})`).orderBy(slots.id).for("update");
    const [target] = await tx.select().from(slots).where(eq(slots.id, newSlotId));
    if (!target || target.serviceId !== v.serviceId)
      throw new ApiError(400, "You can only move to another time for the same service.");
    if (!isFuture(target.date, target.startTime)) throw new ApiError(409, "That time has already passed.");
    const [cur] = await tx.select().from(bookings).where(eq(bookings.id, v.id)).for("update");
    if (cur.status !== "confirmed") throw new ApiError(409, "This booking is no longer active.");
    if (!(await takePlace(tx, newSlotId)))
      throw new ApiError(409, "Sorry, that time just filled up. Please pick another.", { code: "slot_full" });
    await freePlace(tx, v.slotId);
    await tx
      .update(bookings)
      .set({ slotId: newSlotId, rescheduledFrom: v.slotId, updatedAt: new Date() })
      .where(eq(bookings.id, v.id));
  });
  return (await getBookingView(v.id))!;
}

export async function cancelBooking(v: BookingView, by: "customer" | "salon", reason?: string | null) {
  if (by === "customer") assertChangeable(v);
  else if (v.status !== "confirmed") throw new ApiError(409, `This booking is already ${v.status.replace("_", "-")}.`);
  await db.transaction(async (tx) => {
    const [b] = await tx
      .update(bookings)
      .set({ status: "cancelled", cancelledBy: by, cancelReason: reason ?? null, cancelledAt: new Date(), updatedAt: new Date() })
      .where(and(eq(bookings.id, v.id), eq(bookings.status, "confirmed")))
      .returning({ slotId: bookings.slotId });
    if (!b) throw new ApiError(409, "This booking was already cancelled.");
    await freePlace(tx, b.slotId);
  });
  return (await getBookingView(v.id))!;
}

export async function setEmailStatus(id: number, status: string) {
  await db.update(bookings).set({ emailStatus: status }).where(eq(bookings.id, id));
}
