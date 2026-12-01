import { db } from "@/db";
import { stores } from "@/db/schema";
import { eq } from "drizzle-orm";
import { handle, json, ApiError } from "@/lib/http";
import { generateSlots } from "@/lib/slots";

// Nightly (Vercel Cron): keep 14 days of slots open for every active salon.
export const GET = handle(async (req: Request) => {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "Unauthorized");
  const active = await db.select({ id: stores.id }).from(stores).where(eq(stores.isActive, true));
  let created = 0;
  for (const s of active) created += await generateSlots(s.id);
  return json({ salons: active.length, slotsChecked: created });
});
