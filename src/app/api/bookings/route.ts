import { z } from "zod";
import { handle, json, originOf } from "@/lib/http";
import { createBooking, emailInfo, publicView, setEmailStatus } from "@/lib/booking";
import { sendBookingConfirmation } from "@/lib/email";
import { notifySalon } from "@/lib/salon-notify";

const Body = z.object({
  slotId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Please enter your name.").max(80),
  phone: z.string().refine((p) => /^(\+?91)?[6-9]\d{9}$/.test(p.replace(/[\s-]/g, "")), "Enter a 10-digit Indian mobile number."),
  email: z.string().trim().email("Enter a valid email address."),
});

export const POST = handle(async (req: Request) => {
  const body = Body.parse(await req.json());
  const v = await createBooking(body);
  const origin = originOf(req);
  const [status] = await Promise.all([sendBookingConfirmation(emailInfo(v, origin)), notifySalon(v, "new", origin)]);
  await setEmailStatus(v.id, status);
  return json({ ...publicView(v), emailStatus: status }, 201);
});
