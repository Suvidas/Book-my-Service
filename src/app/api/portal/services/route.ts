import { z } from "zod";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { services, slots } from "@/db/schema";
import { handle, json, ApiError } from "@/lib/http";
import { logChange, requireManager, requireStore, requireUser } from "@/lib/portal";
import { generateSlots, regenerateSlots } from "@/lib/slots";
import { todayIST } from "@/lib/time";

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const store = await requireStore(u, new URL(req.url).searchParams.get("store"));
  return json(
    await db.select().from(services).where(eq(services.storeId, store.id)).orderBy(asc(services.sortOrder), asc(services.id)),
  );
});

// No .default() here: on PATCH a missing field must stay untouched, not be reset.
const Fields = z.object({
  category: z.string().trim().min(1, "Add a category.").max(40),
  name: z.string().trim().min(2, "Add a service name.").max(80),
  description: z.string().trim().max(160),
  durationMin: z.coerce.number().int().min(10, "Duration must be at least 10 minutes.").max(480),
  priceInr: z.coerce.number().int().min(0).max(1_000_000),
  priceType: z.enum(["fixed", "from"]),
  capacityPerSlot: z.coerce.number().int().min(1, "Capacity must be at least 1.").max(50),
  sortOrder: z.coerce.number().int(),
  isActive: z.boolean(),
});
const CreateFields = Fields.partial({ description: true, sortOrder: true, isActive: true });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const body = await req.json();
  const store = await requireStore(u, body.store);
  const f = CreateFields.parse(body);
  const [svc] = await db
    .insert(services)
    .values({ ...f, description: f.description ?? "", sortOrder: f.sortOrder ?? 0, isActive: f.isActive ?? true, storeId: store.id })
    .returning();
  await generateSlots(store.id, { serviceId: svc.id });
  await logChange(u, store.id, "service.added", { name: svc.name, price: svc.priceInr });
  return json(svc, 201);
});

export const PATCH = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const body = await req.json();
  const store = await requireStore(u, body.store);
  const id = z.coerce.number().int().parse(body.id);
  const f = Fields.partial().parse(body);
  const [before] = await db.select().from(services).where(and(eq(services.id, id), eq(services.storeId, store.id)));
  if (!before) throw new ApiError(404, "Service not found.");
  const [after] = await db.update(services).set(f).where(eq(services.id, id)).returning();

  if (after.capacityPerSlot !== before.capacityPerSlot) {
    // New capacity for future slots, never below the people already booked.
    await db
      .update(slots)
      .set({ capacity: sql`GREATEST(${after.capacityPerSlot}, ${slots.bookedCount})` })
      .where(and(eq(slots.serviceId, id), gte(slots.date, todayIST())));
  }
  if (after.durationMin !== before.durationMin || after.isActive !== before.isActive) {
    await regenerateSlots(store.id, id); // booked slots always stay
  }
  const changed = Object.fromEntries(
    Object.keys(f).filter((k) => (before as Record<string, unknown>)[k] !== (after as Record<string, unknown>)[k])
      .map((k) => [k, { from: (before as Record<string, unknown>)[k], to: (after as Record<string, unknown>)[k] }]),
  );
  await logChange(u, store.id, "service.changed", { service: after.name, changed });
  return json(after);
});
