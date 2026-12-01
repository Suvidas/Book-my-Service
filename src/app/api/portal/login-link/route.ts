import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { salonUsers } from "@/db/schema";
import { handle, json, originOf } from "@/lib/http";
import { createLoginToken } from "@/lib/auth";
import { sendLoginLink } from "@/lib/email";

const Body = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address.") });

export const POST = handle(async (req: Request) => {
  const { email } = Body.parse(await req.json());
  const [user] = await db.select().from(salonUsers).where(eq(salonUsers.email, email));
  if (user) {
    const token = await createLoginToken(user.id);
    await sendLoginLink(user.email, user.name, `${originOf(req)}/api/portal/verify?token=${token}`, false);
  }
  // Same answer either way, so nobody can probe which emails have accounts.
  return json({ ok: true, message: "If that email has a portal account, a login link is on its way." });
});
