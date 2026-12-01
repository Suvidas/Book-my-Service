"use client";

import { useState } from "react";
import Link from "next/link";
import { api, ClientApiError } from "@/lib/client";
import { SlotPicker, dateLabel, timeLabel, type PickedSlot } from "@/components/slot-picker";
import { ManageBooking, type Booking } from "@/app/manage/manage-booking";

/** Minutes from now (IST) until a slot's date + HH:MM start. */
function minutesUntilSlot(date: string, time: string) {
  const [h, m] = time.split(":").map(Number);
  const slotUtcMs = Date.parse(`${date}T00:00:00Z`) + (h * 60 + m - 330) * 60_000;
  return Math.round((slotUtcMs - Date.now()) / 60_000);
}

export function BookingFlow({ storeId, serviceId }: { storeId: number; serviceId: number }) {
  const [slot, setSlot] = useState<PickedSlot | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [booked, setBooked] = useState<Booking | null>(null);

  const phoneOk = /^(\+?91)?[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, ""));
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      const b = await api<Booking>("/api/bookings", { method: "POST", body: { slotId: slot.id, ...form } });
      setBooked(b);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const e2 = err as ClientApiError;
      setError(e2.message);
      if (e2.status === 409) {
        setSlot(null);
        setRefreshKey((k) => k + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  if (booked) {
    return (
      <div className="space-y-4">
        <h2 className="text-2xl font-bold">You&apos;re booked, {booked.name.split(" ")[0]}!</h2>
        <p className={`rounded-lg px-4 py-3 text-sm ${booked.emailStatus === "sent" ? "bg-accent-soft" : "bg-warn-soft"}`}>
          {booked.emailStatus === "sent"
            ? `We've emailed these details to ${form.email.trim()}.`
            : "We couldn't email your confirmation, so please take a screenshot of this page. Your booking is confirmed."}
        </p>
        <ManageBooking initialId={booked.bookingId} initialPhone={form.phone} initialBooking={booked} summaryHeading="Your booking ID" />
        <p className="text-sm text-muted">
          Later, you can change it from <Link href={`/manage?id=${booked.bookingId}`} className="underline">Manage booking</Link>{" "}
          with your booking ID and mobile number, up to 2 hours before.
        </p>
      </div>
    );
  }

  const minutesAway = slot ? minutesUntilSlot(slot.date, slot.time) : null;

  return (
    <div className="space-y-8">
      <section aria-labelledby="pick-time">
        <h2 id="pick-time" className="mb-3 text-lg font-semibold">
          1. Pick a date and time
        </h2>
        <SlotPicker storeId={storeId} serviceId={serviceId} selected={slot} onPick={setSlot} refreshKey={refreshKey} />
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm">
          {error}
        </p>
      )}

      <section aria-labelledby="details">
        <h2 id="details" className="mb-3 text-lg font-semibold">
          2. Your details
        </h2>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="name" className="label">
              Name
            </label>
            <input id="name" className="input" autoComplete="name" required minLength={2} value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="phone" className="label">
              Mobile number
            </label>
            <input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" required
              placeholder="10-digit mobile" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
              aria-invalid={form.phone !== "" && !phoneOk} />
            {form.phone !== "" && !phoneOk && <p className="mt-1 text-xs text-danger">Enter a 10-digit Indian mobile number.</p>}
            <p className="mt-1 text-xs text-muted">You&apos;ll need it with your booking ID to change the booking.</p>
          </div>
          <div>
            <label htmlFor="email" className="label">
              Email
            </label>
            <input id="email" className="input" type="email" autoComplete="email" required value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} aria-invalid={form.email !== "" && !emailOk} />
            {form.email !== "" && !emailOk && <p className="mt-1 text-xs text-danger">Enter a valid email address.</p>}
          </div>
          <button className="btn-primary w-full py-3 text-base" disabled={!slot || busy || !phoneOk || !emailOk || form.name.trim().length < 2}>
            {busy ? "Booking…" : slot ? `Book ${dateLabel(slot.date)}, ${timeLabel(slot.time)}` : "Pick a time first"}
          </button>
          {minutesAway !== null && minutesAway < 120 && (
            <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm">
              This time is less than 2 hours away, so once booked it can&apos;t be rescheduled or cancelled online.
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
