import { z } from "zod";
import { handle, json, originOf } from "@/lib/http";
import { cancelBooking, emailInfo, findCustomerBooking, publicView, setEmailStatus } from "@/lib/booking";
import { sendCancellation } from "@/lib/email";
import { notifySalon } from "@/lib/salon-notify";

const Body = z.object({ phone: z.string() });

export const POST = handle(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const { phone } = Body.parse(await req.json());
  const v = await findCustomerBooking((await ctx.params).code, phone);
  const updated = await cancelBooking(v, "customer");
  const origin = originOf(req);
  const [status] = await Promise.all([
    sendCancellation(emailInfo(updated, origin), false),
    notifySalon(updated, "cancelled", origin),
  ]);
  await setEmailStatus(updated.id, status);
  return json(publicView(updated));
});
