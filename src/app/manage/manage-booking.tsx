"use client";

import { useState } from "react";
import { api, ClientApiError } from "@/lib/client";
import { BookingSummary, type BookingInfo } from "@/components/booking-summary";
import { SlotPicker, dateLabel, timeLabel, type PickedSlot } from "@/components/slot-picker";

export type Booking = BookingInfo & { storeId: number; serviceId: number; slotId: number };

/** Look up a booking, or start from one the customer just made (initialBooking + initialPhone). */
export function ManageBooking({
  initialId,
  initialPhone = "",
  initialBooking = null,
  summaryHeading,
}: {
  initialId: string;
  initialPhone?: string;
  initialBooking?: Booking | null;
  summaryHeading?: string;
}) {
  const [code, setCode] = useState(initialId);
  const [phone, setPhone] = useState(initialPhone);
  const [booking, setBooking] = useState<Booking | null>(initialBooking);
  const [mode, setMode] = useState<"view" | "reschedule" | "cancel">("view");
  const [slot, setSlot] = useState<PickedSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setBooking(await api<Booking>(`/api/bookings/${encodeURIComponent(code.trim())}?phone=${encodeURIComponent(phone)}`));
      setMode("view");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reschedule() {
    if (!booking || !slot) return;
    setBusy(true);
    setError(null);
    try {
      const b = await api<Booking>(`/api/bookings/${booking.bookingId}`, { method: "PATCH", body: { phone, slotId: slot.id } });
      setBooking(b);
      setMode("view");
      setSlot(null);
      setNotice(`Done. Your booking is now ${dateLabel(b.date)}, ${timeLabel(b.time)}.`);
    } catch (err) {
      setError((err as Error).message);
      if ((err as ClientApiError).status === 409) {
        setSlot(null);
        setRefreshKey((k) => k + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!booking) return;
    setBusy(true);
    setError(null);
    try {
      const b = await api<Booking>(`/api/bookings/${booking.bookingId}/cancel`, { method: "POST", body: { phone } });
      setBooking(b);
      setMode("view");
      setNotice("Your booking is cancelled.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!booking) {
    return (
      <form onSubmit={lookup} className="card space-y-4 p-5">
        <div>
          <label htmlFor="code" className="label">
            Booking ID
          </label>
          <input id="code" className="input font-mono uppercase" placeholder="BK-1234" required value={code}
            onChange={(e) => setCode(e.target.value)} />
        </div>
        <div>
          <label htmlFor="mphone" className="label">
            Mobile number used to book
          </label>
          <input id="mphone" className="input" type="tel" inputMode="tel" required value={phone}
            onChange={(e) => setPhone(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Finding…" : "Find my booking"}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      {notice && <p className="rounded-lg bg-accent-soft px-4 py-3 text-sm">{notice}</p>}
      <BookingSummary b={booking} heading={summaryHeading} />
      {error && (
        <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm">
          {error}
        </p>
      )}

      {booking.status === "confirmed" && mode === "view" && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            <button className="btn-primary" disabled={!booking.canChange} onClick={() => setMode("reschedule")}>
              Reschedule
            </button>
            <button className="btn-danger" disabled={!booking.canChange} onClick={() => setMode("cancel")}>
              Cancel booking
            </button>
          </div>
          {!booking.canChange && (
            <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm">
              This booking starts in less than 2 hours, so it can&apos;t be rescheduled or cancelled online.
              {booking.salonPhone ? ` Please call the salon on ${booking.salonPhone}.` : " Please contact the salon directly."}
            </p>
          )}
        </div>
      )}

      {mode === "reschedule" && (
        <div className="card space-y-4 p-5">
          <h2 className="font-semibold">Pick a new time for {booking.service}</h2>
          <SlotPicker storeId={booking.storeId} serviceId={booking.serviceId} excludeSlotId={booking.slotId}
            selected={slot} onPick={setSlot} refreshKey={refreshKey} />
          <div className="flex flex-wrap gap-3">
            <button className="btn-primary" disabled={!slot || busy} onClick={reschedule}>
              {busy ? "Moving…" : slot ? `Move to ${dateLabel(slot.date)}, ${timeLabel(slot.time)}` : "Pick a time"}
            </button>
            <button className="btn-ghost" onClick={() => setMode("view")}>
              Keep current time
            </button>
          </div>
        </div>
      )}

      {mode === "cancel" && (
        <div className="card space-y-4 p-5">
          <p>
            Cancel {booking.service} on {dateLabel(booking.date)}, {timeLabel(booking.time)}? This can&apos;t be undone.
          </p>
          <div className="flex flex-wrap gap-3">
            <button className="btn-danger" disabled={busy} onClick={cancel}>
              {busy ? "Cancelling…" : "Yes, cancel"}
            </button>
            <button className="btn-ghost" onClick={() => setMode("view")}>
              Keep booking
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
