import { handle, json, ApiError } from "@/lib/http";

// City / area / PIN code -> lat/lng via OpenStreetMap Nominatim (limited to India).
export const GET = handle(async (req: Request) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 3) throw new ApiError(400, "Type a city, area or PIN code.");
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "BookMyService/1.0 (salon booking web app)", "Accept-Language": "en" },
    next: { revalidate: 86400 },
  });
  if (!res.ok) throw new ApiError(502, "Location search is busy right now. Please try again in a moment.");
  const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  if (!data.length) throw new ApiError(404, "We couldn't find that place. Try a nearby area or a PIN code.");
  return json({ lat: Number(data[0].lat), lng: Number(data[0].lon), label: data[0].display_name });
});
