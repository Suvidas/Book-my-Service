import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers, storeHours, stores } from "@/db/schema";
import { handle, json, ApiError, originOf } from "@/lib/http";
import { logChange, requireOwner, requireUser } from "@/lib/portal";
import { createLoginToken } from "@/lib/auth";
import { sendLoginLink } from "@/lib/email";
import { isValidLatLng } from "@/lib/geo";

const StoreFields = z.object({
  name: z.string().trim().min(2, "Add the salon's name.").max(80),
  type: z.enum(["salon", "spa"]),
  address: z.string().trim().min(5, "Add the full address.").max(200),
  // No .default() here: on PATCH a missing field must stay untouched, not be reset.
  phone: z.string().trim().max(20),
  email: z.string().trim().max(120),
  lat: z.coerce.number(),
  lng: z.coerce.number(),
});

const CreateBody = StoreFields.extend({
  phone: z.string().trim().max(20).default(""),
  email: z.string().trim().max(120).default(""),
  managerName: z.string().trim().min(2, "Add the manager's name.").max(80),
  managerEmail: z.string().trim().toLowerCase().email("Enter the manager's email."),
});

// Owner: create a salon with default hours (Mon–Sat 10:00–20:00, Sunday closed) and invite its manager.
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  requireOwner(u);
  const body = CreateBody.parse(await req.json());
  if (!isValidLatLng(body.lat, body.lng)) throw new ApiError(400, "Find the salon's location first.");
  const [exists] = await db.select({ id: salonUsers.id }).from(salonUsers).where(eq(salonUsers.email, body.managerEmail));
  if (exists) throw new ApiError(409, "The manager's email already has a portal account.");

  const [store] = await db
    .insert(stores)
    .values({ name: body.name, type: body.type, address: body.address, phone: body.phone, email: body.email, lat: body.lat, lng: body.lng })
    .returning();
  await db.insert(storeHours).values(
    Array.from({ length: 7 }, (_, wd) => ({
      storeId: store.id,
      weekday: wd,
      openTime: wd === 0 ? null : "10:00",
      closeTime: wd === 0 ? null : "20:00",
    })),
  );
  const [manager] = await db
    .insert(salonUsers)
    .values({ storeId: store.id, name: body.managerName, email: body.managerEmail, role: "manager" })
    .returning();
  const token = await createLoginToken(manager.id);
  const emailStatus = await sendLoginLink(manager.email, manager.name, `${originOf(req)}/api/portal/verify?token=${token}`, true);
  await logChange(u, store.id, "store.created", { name: store.name, manager: manager.email });
  return json({ id: store.id, emailStatus }, 201);
});

const PatchBody = StoreFields.partial().extend({ id: z.coerce.number().int(), isActive: z.boolean().optional() });

// Owner: edit a salon's details, or hide it from customers (isActive: false).
export const PATCH = handle(async (req: Request) => {
  const u = await requireUser();
  requireOwner(u);
  const { id, ...f } = PatchBody.parse(await req.json());
  const [updated] = await db.update(stores).set({ ...f, updatedAt: new Date() }).where(eq(stores.id, id)).returning();
  if (!updated) throw new ApiError(404, "Salon not found.");
  await logChange(u, id, "store.changed", f);
  return json(updated);
});

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  requireOwner(u);
  const id = Number(new URL(req.url).searchParams.get("id"));
  const [store] = await db.select().from(stores).where(eq(stores.id, id));
  if (!store) throw new ApiError(404, "Salon not found.");
  return json(store);
});
