import { handle, json, ApiError } from "@/lib/http";
import { isValidLatLng, SEARCH_RADIUS_KM } from "@/lib/geo";
import { nearbyStores } from "@/lib/queries";

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lng = Number(u.searchParams.get("lng"));
  const radius = Number(u.searchParams.get("radiusKm") ?? SEARCH_RADIUS_KM);
  if (!u.searchParams.get("lat") || !u.searchParams.get("lng") || !isValidLatLng(lat, lng))
    throw new ApiError(400, "Send a valid lat and lng.");
  const r = Number.isFinite(radius) && radius > 0 && radius <= 50 ? radius : SEARCH_RADIUS_KM;
  return json(await nearbyStores(lat, lng, r));
});
