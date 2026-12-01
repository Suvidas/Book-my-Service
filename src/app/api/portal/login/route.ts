import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers } from "@/db/schema";
import { handle, json, ApiError } from "@/lib/http";
import { checkPassword, createSession } from "@/lib/auth";

const Body = z.object({ email: z.string().trim().toLowerCase(), password: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const { email, password } = Body.parse(await req.json());
  const [user] = await db.select().from(salonUsers).where(eq(salonUsers.email, email));
  if (!user?.passwordHash || !(await checkPassword(password, user.passwordHash)))
    throw new ApiError(401, "Email or password is wrong. You can also ask for a login link.");
  await createSession(user);
  return json({ ok: true });
});
