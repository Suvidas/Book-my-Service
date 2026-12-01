import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers } from "@/db/schema";
import { handle, json } from "@/lib/http";
import { hashPassword } from "@/lib/auth";
import { requireUser } from "@/lib/portal";

const Body = z.object({ password: z.string().min(8, "Use at least 8 characters.").max(200) });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const { password } = Body.parse(await req.json());
  await db.update(salonUsers).set({ passwordHash: await hashPassword(password) }).where(eq(salonUsers.id, u.id));
  return json({ ok: true });
});
