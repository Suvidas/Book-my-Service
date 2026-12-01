"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";

export type PickedSlot = { id: number; time: string; endTime: string; seatsLeft: number; date: string };
type SlotsResponse = { slots: Omit<PickedSlot, "date">[]; nextDateWithRoom: string | null };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function istToday() {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}
function addDays(d: string, n: number) {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export function timeLabel(t: string) {
  const [h, m] = t.split(":").map(Number);
  const s = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${s}` : `${h12} ${s}`;
}
export function dateLabel(d: string) {
  const x = new Date(d + "T00:00:00Z");
  return `${DAYS[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
}

export function SlotPicker({
  storeId,
  serviceId,
  excludeSlotId,
  selected,
  onPick,
  refreshKey = 0,
}: {
  storeId: number;
  serviceId: number;
  excludeSlotId?: number;
  selected: PickedSlot | null;
  onPick: (s: PickedSlot) => void;
  refreshKey?: number;
}) {
  const dates = useMemo(() => {
    const t = istToday();
    return Array.from({ length: 14 }, (_, i) => addDays(t, i));
  }, []);
  const [date, setDate] = useState(dates[0]);
  // Results are tagged with the request they answer, so a new date shows "Loading" without resetting state in the effect.
  const reqKey = `${storeId}:${serviceId}:${date}:${refreshKey}`;
  const [result, setResult] = useState<{ key: string; data?: SlotsResponse; error?: string } | null>(null);
  const current = result?.key === reqKey ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    let live = true;
    api<SlotsResponse>(`/api/slots?storeId=${storeId}&serviceId=${serviceId}&date=${date}`)
      .then((d) => live && setResult({ key: reqKey, data: d }))
      .catch((e) => live && setResult({ key: reqKey, error: e.message }));
    return () => {
      live = false;
    };
  }, [storeId, serviceId, date, reqKey]);

  const list = data?.slots.filter((s) => s.id !== excludeSlotId) ?? [];

  return (
    <div>
      <p className="label">Date</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="listbox" aria-label="Pick a date">
        {dates.map((d, i) => {
          const [dow, ...rest] = dateLabel(d).split(" ");
          return (
            <button
              key={d}
              type="button"
              role="option"
              aria-selected={d === date}
              onClick={() => setDate(d)}
              className={`flex min-w-16 flex-col items-center rounded-lg border px-3 py-2 text-sm ${
                d === date ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface hover:border-accent"
              }`}
            >
              <span className="text-xs">{i === 0 ? "Today" : dow}</span>
              <span className="whitespace-nowrap font-semibold">{rest.join(" ")}</span>
            </button>
          );
        })}
      </div>

      <p className="label mt-4">Time</p>
      {error && <p className="text-sm text-danger">{error}</p>}
      {!data && !error && <p className="text-sm text-muted">Loading times…</p>}
      {data && list.length === 0 && (
        <div className="card p-4 text-sm">
          <p>No free times on {dateLabel(date)}.</p>
          {data.nextDateWithRoom && (
            <button type="button" className="btn-ghost mt-3" onClick={() => setDate(data.nextDateWithRoom!)}>
              See {dateLabel(data.nextDateWithRoom)}
            </button>
          )}
        </div>
      )}
      {list.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {list.map((s) => {
            const isSel = selected?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onPick({ ...s, date })}
                aria-pressed={isSel}
                className={`rounded-lg border px-2 py-2 text-sm ${
                  isSel ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface hover:border-accent"
                }`}
              >
                <span className="block font-semibold">{timeLabel(s.time)}</span>
                <span className={`block text-xs ${isSel ? "" : "text-muted"}`}>
                  {s.seatsLeft <= 2 ? `${s.seatsLeft} left` : "Available"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
