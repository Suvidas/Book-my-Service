import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { services, slots, stores } from "@/db/schema";
import { distanceKm, SEARCH_RADIUS_KM } from "./geo";
import { hoursOn, loadHours } from "./slots";
import { hhmm, isFuture, todayIST } from "./time";
import { priceLabel } from "./booking";

export async function nearbyStores(lat: number, lng: number, radiusKm = SEARCH_RADIUS_KM) {
  const rows = await db
    .select({
      store: stores,
      // Fully qualified names: inside a subquery an unqualified "id" would bind to the inner table.
      minPrice: sql<number | null>`(SELECT MIN(sv.price_inr) FROM services sv WHERE sv.store_id = "stores"."id" AND sv.is_active)`,
    })
    .from(stores)
    .where(eq(stores.isActive, true));

  const today = todayIST();
  const withDistance = await Promise.all(
    rows.map(async ({ store, minPrice }) => {
      const h = hoursOn(await loadHours(store.id), today);
      return {
        id: store.id,
        name: store.name,
        type: store.type,
        address: store.address,
        isDemo: store.isDemo,
        distanceKm: Math.round(distanceKm(lat, lng, store.lat, store.lng) * 10) / 10,
        todayHours: h ? `${hhmm(h.open)}–${hhmm(h.close)}` : null,
        startingPrice: minPrice === null ? null : Number(minPrice),
      };
    }),
  );
  withDistance.sort((a, b) => a.distanceKm - b.distanceKm);
  const inRadius = withDistance.filter((s) => s.distanceKm <= radiusKm);
  return { stores: inRadius, nearestOutside: inRadius.length ? [] : withDistance.slice(0, 3) };
}

export async function getStore(id: number) {
  const [store] = await db.select().from(stores).where(and(eq(stores.id, id), eq(stores.isActive, true)));
  return store ?? null;
}

export async function storeMenu(storeId: number) {
  const rows = await db
    .select()
    .from(services)
    .where(and(eq(services.storeId, storeId), eq(services.isActive, true)))
    .orderBy(asc(services.sortOrder), asc(services.id));
  return rows.map((s) => ({
    id: s.id,
    category: s.category,
    name: s.name,
    description: s.description,
    durationMin: s.durationMin,
    priceInr: s.priceInr,
    priceType: s.priceType,
    priceLabel: priceLabel(s.priceInr, s.priceType),
  }));
}

export async function getService(storeId: number, serviceId: number) {
  const [s] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, serviceId), eq(services.storeId, storeId), eq(services.isActive, true)));
  return s ?? null;
}

/** Times that still have room for a service on a date (future, not blocked, not full). */
export async function availableSlots(storeId: number, serviceId: number, date: string) {
  const rows = await db
    .select()
    .from(slots)
    .where(
      and(
        eq(slots.storeId, storeId),
        eq(slots.serviceId, serviceId),
        eq(slots.date, date),
        eq(slots.isBlocked, false),
        sql`${slots.bookedCount} < ${slots.capacity}`,
      ),
    )
    .orderBy(asc(slots.startTime));
  return rows
    .filter((s) => isFuture(s.date, s.startTime))
    .map((s) => ({ id: s.id, time: hhmm(s.startTime), endTime: hhmm(s.endTime), seatsLeft: s.capacity - s.bookedCount }));
}

/** First date (from `from`, within 14 days) that has any free slot for the service. */
export async function nextDateWithRoom(storeId: number, serviceId: number, from: string) {
  const rows = await db
    .select({ date: slots.date, startTime: slots.startTime })
    .from(slots)
    .where(
      and(
        eq(slots.storeId, storeId),
        eq(slots.serviceId, serviceId),
        sql`${slots.date} >= ${from}`,
        eq(slots.isBlocked, false),
        sql`${slots.bookedCount} < ${slots.capacity}`,
      ),
    )
    .orderBy(asc(slots.date), asc(slots.startTime))
    .limit(200);
  return rows.find((r) => isFuture(r.date, r.startTime))?.date ?? null;
}
