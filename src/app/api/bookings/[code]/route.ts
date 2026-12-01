import { z } from "zod";
import { handle, json, originOf } from "@/lib/http";
import { emailInfo, findCustomerBooking, publicView, rescheduleBooking, setEmailStatus } from "@/lib/booking";
import { sendRescheduleConfirmation } from "@/lib/email";
import { notifySalon } from "@/lib/salon-notify";

type Ctx = { params: Promise<{ code: string }> };

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const phone = new URL(req.url).searchParams.get("phone") ?? "";
  const v = await findCustomerBooking((await ctx.params).code, phone);
  return json(publicView(v));
});

const Body = z.object({ phone: z.string(), slotId: z.coerce.number().int().positive() });

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const body = Body.parse(await req.json());
  const v = await findCustomerBooking((await ctx.params).code, body.phone);
  const updated = await rescheduleBooking(v, body.slotId);
  const origin = originOf(req);
  const [status] = await Promise.all([
    sendRescheduleConfirmation(emailInfo(updated, origin)),
    notifySalon(updated, "rescheduled", origin, { previous: { date: v.date, time: v.time } }),
  ]);
  await setEmailStatus(updated.id, status);
  return json(publicView(updated));
});
