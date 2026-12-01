import { z } from "zod";
import { handle, json, originOf } from "@/lib/http";
import { cancelBooking, emailInfo, findCustomerBooking, publicView, setEmailStatus } from "@/lib/booking";
import { sendCancellation } from "@/lib/email";

const Body = z.object({ phone: z.string() });

export const POST = handle(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const { phone } = Body.parse(await req.json());
  const v = await findCustomerBooking((await ctx.params).code, phone);
  const updated = await cancelBooking(v, "customer");
  const status = await sendCancellation(emailInfo(updated, originOf(req)), false);
  await setEmailStatus(updated.id, status);
  return json(publicView(updated));
});
