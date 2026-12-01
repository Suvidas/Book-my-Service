"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ClientApiError } from "@/lib/client";
import { dateLabel, timeLabel } from "@/components/slot-picker";
import { AffectedList, usePortal } from "../portal-shell";

type Slot = { id: number; serviceId: number; service: string; time: string; endTime: string; capacity: number; booked: number; isBlocked: boolean };
type Svc = { id: number; name: string };
type Affected = { bookingId: string; name: string; phone: string; service: string; date: string; time: string }[];
type Pending = { message: string; list: Affected; retry?: () => void };

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export default function SlotsPage() {
  const { storeId, q } = usePortal();
  const [date, setDate] = useState(istToday());
  const [serviceId, setServiceId] = useState("");
  const [services, setServices] = useState<Svc[]>([]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (storeId) api<Svc[]>(`/api/portal/services?${q}`).then((s) => { setServices(s); if (s[0]) setServiceId(String(s[0].id)); }).catch(() => {});
  }, [storeId, q]);

  const load = useCallback(() => {
    if (!storeId || !serviceId) return;
    const p = new URLSearchParams(q);
    p.set("date", date);
    p.set("serviceId", serviceId);
    api<Slot[]>(`/api/portal/slots?${p}`).then(setSlots).catch((e) => setMsg({ text: e.message, bad: true }));
  }, [storeId, q, date, serviceId]);
  useEffect(load, [load]);

  async function run(fn: (confirm: boolean) => Promise<unknown>, confirm = false) {
    setBusy(true);
    setMsg(null);
    try {
      await fn(confirm);
      setPending(null);
      load();
    } catch (e) {
      const err = e as ClientApiError;
      const list = (err.data.affected as Affected) ?? [];
      if (err.data.code === "affects_bookings") setPending({ message: err.message, list, retry: () => run(fn, true) });
      else if (err.data.code === "capacity_below_booked") setPending({ message: err.message, list });
      else setMsg({ text: err.message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  const patchSlot = (s: Slot, body: Record<string, unknown>) =>
    run((confirm) => api(`/api/portal/slots/${s.id}`, { method: "PATCH", body: { ...body, confirm, store: storeId } }));
  const blockDay = (block: boolean, allServices: boolean) =>
    run((confirm) =>
      api("/api/portal/slots/day", { method: "POST", body: { date, block, confirm, store: storeId, serviceId: allServices ? undefined : Number(serviceId) } }),
    );

  return (
    <div>
      <h1 className="text-xl font-bold">Slots</h1>
      <p className="mt-1 text-sm text-muted">Block times when staff are away, or change how many customers a slot takes. Blocking keeps existing bookings.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="sdate" className="label">Date</label>
          <input id="sdate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ssvc" className="label">Service</label>
          <select id="ssvc" className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button className="btn-ghost" disabled={busy} onClick={() => blockDay(true, false)}>Block this service all day</button>
        <button className="btn-ghost" disabled={busy} onClick={() => blockDay(true, true)}>Block whole day (all services)</button>
        <button className="btn-ghost" disabled={busy} onClick={() => blockDay(false, true)}>Unblock whole day</button>
      </div>

      <div className="mt-4 space-y-3">
        {pending && (
          <AffectedList message={pending.message} affected={pending.list} busy={busy}
            onConfirm={pending.retry} onCancel={() => setPending(null)} />
        )}
        {msg && <p role="status" className={`text-sm ${msg.bad ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
      </div>

      <h2 className="mt-6 font-semibold">{dateLabel(date)}</h2>
      {!slots && <p className="mt-2 text-sm text-muted">Loading…</p>}
      {slots?.length === 0 && <p className="card mt-2 p-6 text-muted">No slots that day (the salon may be closed).</p>}
      {slots && slots.length > 0 && (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {slots.map((s) => (
            <li key={s.id} className={`card flex items-center justify-between gap-2 p-3 ${s.isBlocked ? "opacity-60" : ""}`}>
              <div>
                <p className="font-semibold tabular-nums">{timeLabel(s.time)}–{timeLabel(s.endTime)}</p>
                <p className="text-xs text-muted">
                  {s.isBlocked ? "Blocked · " : ""}
                  {s.booked}/{s.capacity} booked
                </p>
              </div>
              <div className="flex items-center gap-1">
                <label className="sr-only" htmlFor={`cap${s.id}`}>Capacity</label>
                <select id={`cap${s.id}`} className="input w-16 px-2 py-1" value={s.capacity} disabled={busy}
                  onChange={(e) => patchSlot(s, { capacity: Number(e.target.value) })}>
                  {Array.from({ length: Math.max(10, s.capacity) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <button className="btn-ghost px-2 py-1 text-xs" disabled={busy} onClick={() => patchSlot(s, { isBlocked: !s.isBlocked })}>
                  {s.isBlocked ? "Unblock" : "Block"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
