"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { dateLabel, timeLabel } from "@/components/slot-picker";
import { usePortal } from "./portal-shell";

type Row = {
  id: number;
  bookingId: string;
  date: string;
  time: string;
  service: string;
  serviceId: number;
  priceLabel: string;
  name: string;
  phone: string;
  status: string;
  cancelReason: string | null;
};
type Svc = { id: number; name: string };

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const STATUS_STYLE: Record<string, string> = {
  confirmed: "bg-accent-soft",
  completed: "bg-line",
  no_show: "bg-warn-soft",
  cancelled: "bg-warn-soft line-through",
};

export default function BookingsPage() {
  const { storeId, q, isManager } = usePortal();
  const [date, setDate] = useState(istToday());
  const [upcoming, setUpcoming] = useState(false);
  const [serviceId, setServiceId] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [services, setServices] = useState<Svc[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    if (!storeId) return;
    try {
      const p = new URLSearchParams(q);
      p.set("date", date);
      if (upcoming) p.set("range", "upcoming");
      if (serviceId) p.set("serviceId", serviceId);
      setRows(await api<Row[]>(`/api/portal/bookings?${p}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [storeId, q, date, upcoming, serviceId]);

  useEffect(() => {
    // Fetch on mount/filter change; state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 60_000); // new bookings appear within a minute
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!storeId) return;
    api<Svc[]>(`/api/portal/services?${q}`).then(setServices).catch(() => {});
  }, [storeId, q]);

  async function act(r: Row, action: "completed" | "no_show" | "cancel", why?: string) {
    try {
      await api(`/api/portal/bookings/${r.id}`, { method: "PATCH", body: { action, reason: why, store: storeId } });
      setCancelling(null);
      setReason("");
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const active = rows?.filter((r) => r.status !== "cancelled").length ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="bdate" className="label">
            {upcoming ? "From" : "Date"}
          </label>
          <input id="bdate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor="bsvc" className="label">
            Service
          </label>
          <select id="bsvc" className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            <option value="">All services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2.5 text-sm">
          <input type="checkbox" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} />
          Next 14 days
        </label>
        <button className="btn-ghost" onClick={() => { setDate(istToday()); setUpcoming(false); }}>
          Today
        </button>
      </div>

      <h1 className="mt-6 text-xl font-bold">
        {upcoming ? `Bookings from ${dateLabel(date)}` : `Bookings on ${dateLabel(date)}`}
        {rows && <span className="ml-2 text-base font-normal text-muted">({active} active)</span>}
      </h1>
      <p className="text-xs text-muted">Refreshes every minute.</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}

      {cancelling && (
        <div className="card mt-4 space-y-3 p-4">
          <p className="font-semibold">
            Cancel {cancelling.bookingId} for {cancelling.name}? They&apos;ll get an email with your reason.
          </p>
          <label htmlFor="reason" className="label">Reason for the customer</label>
          <input id="reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Stylist unwell; please rebook another time" />
          <div className="flex gap-2">
            <button className="btn-danger" disabled={!reason.trim()} onClick={() => act(cancelling, "cancel", reason)}>
              Cancel booking
            </button>
            <button className="btn-ghost" onClick={() => setCancelling(null)}>Keep it</button>
          </div>
        </div>
      )}

      {!rows && !error && <p className="mt-6 text-sm text-muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="card mt-6 p-6 text-muted">No bookings for this {upcoming ? "period" : "day"} yet.</p>}
      {rows && rows.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-3">When</th>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Service</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-3 pr-3 tabular-nums">
                    {upcoming && <span className="block text-xs text-muted">{dateLabel(r.date)}</span>}
                    <span className="font-semibold">{timeLabel(r.time)}</span>
                    <span className="block font-mono text-xs text-muted">{r.bookingId}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="font-medium">{r.name}</span>
                    <a href={`tel:${r.phone}`} className="block text-muted underline-offset-2 hover:underline">{r.phone}</a>
                  </td>
                  <td className="py-3 pr-3">
                    {r.service}
                    <span className="block text-muted">{r.priceLabel}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[r.status] ?? ""}`}>
                      {r.status.replace("_", "-")}
                    </span>
                    {r.cancelReason && <span className="mt-1 block text-xs text-muted">{r.cancelReason}</span>}
                  </td>
                  <td className="py-3 text-right">
                    {r.status === "confirmed" && (
                      <div className="flex flex-wrap justify-end gap-1">
                        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => act(r, "completed")}>Completed</button>
                        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => act(r, "no_show")}>No-show</button>
                        {isManager && (
                          <button className="btn-danger px-2 py-1 text-xs" onClick={() => { setCancelling(r); setReason(""); }}>
                            Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
