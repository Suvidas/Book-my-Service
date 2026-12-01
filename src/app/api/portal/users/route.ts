import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers } from "@/db/schema";
import { handle, json, ApiError, originOf } from "@/lib/http";
import { logChange, requireManager, requireStore, requireUser } from "@/lib/portal";
import { createLoginToken } from "@/lib/auth";
import { sendLoginLink } from "@/lib/email";

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const store = await requireStore(u, new URL(req.url).searchParams.get("store"));
  return json(
    await db
      .select({ id: salonUsers.id, name: salonUsers.name, email: salonUsers.email, role: salonUsers.role, lastLoginAt: salonUsers.lastLoginAt })
      .from(salonUsers)
      .where(eq(salonUsers.storeId, store.id))
      .orderBy(asc(salonUsers.name)),
  );
});

const Body = z.object({
  store: z.coerce.number().optional(),
  name: z.string().trim().min(2, "Add their name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: z.enum(["manager", "staff"]),
});

// Invite a person to this salon's portal; they get a one-time login link by email.
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const body = Body.parse(await req.json());
  const store = await requireStore(u, body.store);
  const [exists] = await db.select({ id: salonUsers.id }).from(salonUsers).where(eq(salonUsers.email, body.email));
  if (exists) throw new ApiError(409, "That email already has a portal account.");
  const [created] = await db
    .insert(salonUsers)
    .values({ storeId: store.id, name: body.name, email: body.email, role: body.role })
    .returning();
  const token = await createLoginToken(created.id);
  const emailStatus = await sendLoginLink(created.email, created.name, `${originOf(req)}/api/portal/verify?token=${token}`, true);
  await logChange(u, store.id, "user.invited", { email: created.email, role: created.role });
  return json({ id: created.id, emailStatus }, 201);
});

export const DELETE = handle(async (req: Request) => {
  const u = await requireUser();
  requireManager(u);
  const p = new URL(req.url).searchParams;
  const store = await requireStore(u, p.get("store"));
  const id = Number(p.get("id"));
  if (id === u.id) throw new ApiError(400, "You can't remove yourself.");
  const [removed] = await db
    .delete(salonUsers)
    .where(and(eq(salonUsers.id, id), eq(salonUsers.storeId, store.id)))
    .returning({ email: salonUsers.email });
  if (!removed) throw new ApiError(404, "Person not found.");
  await logChange(u, store.id, "user.removed", { email: removed.email });
  return json({ ok: true });
});
