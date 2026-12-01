import { handle, json, ApiError } from "@/lib/http";
import { availableSlots, getService, nextDateWithRoom } from "@/lib/queries";
import { addDays, todayIST } from "@/lib/time";
import { BOOKING_WINDOW_DAYS } from "@/lib/slots";

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  const storeId = Number(u.searchParams.get("storeId"));
  const serviceId = Number(u.searchParams.get("serviceId"));
  const date = u.searchParams.get("date") ?? "";
  const today = todayIST();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays(today, BOOKING_WINDOW_DAYS - 1))
    throw new ApiError(400, "Pick a date from today up to 14 days ahead.");
  const service = await getService(storeId, serviceId);
  if (!service) throw new ApiError(404, "Service not found.");
  const list = await availableSlots(storeId, serviceId, date);
  const nextDate = list.length ? null : await nextDateWithRoom(storeId, serviceId, addDays(date, 1));
  return json({ slots: list, nextDateWithRoom: nextDate });
});
