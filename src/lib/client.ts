"use client";

export class ClientApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** fetch JSON; throws ClientApiError with the server's message on failure. */
export async function api<T = unknown>(path: string, init?: Omit<RequestInit, "body"> & { body?: unknown }): Promise<T> {
  const { body, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      headers: { "Content-Type": "application/json", ...(rest.headers ?? {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ClientApiError("You seem to be offline. Check your connection and try again.", 0, {});
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ClientApiError(data.error ?? "Something went wrong. Please try again.", res.status, data);
  return data as T;
}

/** Download an .ics calendar file for a booking. */
export function downloadIcs(b: { bookingId: string; salon: string; address: string; service: string; date: string; time: string; endTime: string }) {
  const dt = (d: string, t: string) => `${d.replaceAll("-", "")}T${t.replace(":", "")}00`;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Book my Service//EN",
    "BEGIN:VEVENT",
    `UID:${b.bookingId}@bookmyservice`,
    `DTSTART;TZID=Asia/Kolkata:${dt(b.date, b.time)}`,
    `DTEND;TZID=Asia/Kolkata:${dt(b.date, b.endTime)}`,
    `SUMMARY:${b.service} at ${b.salon}`,
    `LOCATION:${b.address.replace(/,/g, "\\,")}`,
    `DESCRIPTION:Booking ${b.bookingId}. Reschedule or cancel up to 2 hours before.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${b.bookingId}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
