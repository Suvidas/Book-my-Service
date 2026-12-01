"use client";

import { useEffect, useState } from "react";
import { api, ClientApiError } from "@/lib/client";
import { dateLabel } from "@/components/slot-picker";
import { AffectedList, usePortal } from "../portal-shell";

type Day = { weekday: number; open: string | null; close: string | null };
type Affected = { bookingId: string; name: string; phone: string; service: string; date: string; time: string }[];
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function HoursPage() {
  const { storeId, q } = usePortal();
  const [weekly, setWeekly] = useState<Day[] | null>(null);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [newHoliday, setNewHoliday] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [affected, setAffected] = useState<{ message: string; list: Affected } | null>(null);

  useEffect(() => {
    if (!storeId) return;
    api<{ weekly: Day[]; holidays: string[] }>(`/api/portal/hours?${q}`)
      .then((d) => { setWeekly(d.weekly); setHolidays(d.holidays); })
      .catch((e) => setMsg({ text: e.message, bad: true }));
  }, [storeId, q]);

  function setDay(wd: number, patch: Partial<Day>) {
    setWeekly((w) => w!.map((d) => (d.weekday === wd ? { ...d, ...patch } : d)));
  }

  async function save(confirm = false) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ keptBookings: number }>("/api/portal/hours", { method: "PUT", body: { store: storeId, weekly, holidays, confirm } });
      setAffected(null);
      setMsg({ text: `Hours saved and slots updated for the next 14 days.${r.keptBookings ? ` ${r.keptBookings} booking(s) outside the new hours were kept.` : ""}` });
    } catch (e) {
      const err = e as ClientApiError;
      if (err.data.code === "affects_bookings") setAffected({ message: err.message, list: err.data.affected as Affected });
      else setMsg({ text: err.message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  if (!weekly) return <p className="text-sm text-muted">{msg?.text ?? "Loading…"}</p>;

  return (
    <div className="max-w-xl">
      <h1 className="text-xl font-bold">Opening hours</h1>
      <p className="mt-1 text-sm text-muted">Slots for the next 14 days follow these hours. Changing them never removes a confirmed booking.</p>
      <div className="card mt-4 divide-y divide-line">
        {ORDER.map((wd) => {
          const d = weekly.find((x) => x.weekday === wd)!;
          const open = d.open !== null;
          return (
            <div key={wd} className="flex flex-wrap items-center gap-3 p-3">
              <span className="w-24 font-medium">{NAMES[wd]}</span>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={open}
                  onChange={(e) => setDay(wd, e.target.checked ? { open: "10:00", close: "20:00" } : { open: null, close: null })} />
                Open
              </label>
              {open ? (
                <>
                  <label className="sr-only" htmlFor={`o${wd}`}>{NAMES[wd]} opens</label>
                  <input id={`o${wd}`} type="time" className="input w-auto" value={d.open!} onChange={(e) => setDay(wd, { open: e.target.value })} />
                  <span className="text-muted">to</span>
                  <label className="sr-only" htmlFor={`c${wd}`}>{NAMES[wd]} closes</label>
                  <input id={`c${wd}`} type="time" className="input w-auto" value={d.close!} onChange={(e) => setDay(wd, { close: e.target.value })} />
                </>
              ) : (
                <span className="text-sm text-muted">Closed (weekly off)</span>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="mt-8 font-semibold">Holidays</h2>
      <div className="mt-2 flex gap-2">
        <label className="sr-only" htmlFor="hol">Holiday date</label>
        <input id="hol" type="date" className="input w-auto" value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} />
        <button className="btn-ghost" disabled={!newHoliday || holidays.includes(newHoliday)}
          onClick={() => { setHolidays([...holidays, newHoliday].sort()); setNewHoliday(""); }}>
          Add holiday
        </button>
      </div>
      {holidays.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {holidays.map((h) => (
            <li key={h} className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm">
              {dateLabel(h)}
              <button aria-label={`Remove ${h}`} className="text-muted hover:text-danger" onClick={() => setHolidays(holidays.filter((x) => x !== h))}>×</button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 space-y-3">
        {affected && (
          <AffectedList message={affected.message} affected={affected.list} busy={busy}
            onConfirm={() => save(true)} onCancel={() => setAffected(null)} />
        )}
        {msg && <p role="status" className={`text-sm ${msg.bad ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
        <button className="btn-primary" disabled={busy} onClick={() => save(false)}>{busy ? "Saving…" : "Save hours"}</button>
      </div>
    </div>
  );
}
