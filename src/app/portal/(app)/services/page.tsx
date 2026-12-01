"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { usePortal } from "../portal-shell";

type Service = {
  id: number;
  category: string;
  name: string;
  description: string;
  durationMin: number;
  priceInr: number;
  priceType: "fixed" | "from";
  capacityPerSlot: number;
  sortOrder: number;
  isActive: boolean;
};

const blank: Omit<Service, "id"> = {
  category: "",
  name: "",
  description: "",
  durationMin: 30,
  priceInr: 0,
  priceType: "fixed",
  capacityPerSlot: 5,
  sortOrder: 0,
  isActive: true,
};

function ServiceForm({ initial, onSave, onCancel, busy }: {
  initial: Omit<Service, "id">;
  onSave: (v: Omit<Service, "id">) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [v, setV] = useState(initial);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV({ ...v, [k]: val });
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <div>
        <label className="label" htmlFor="s-cat">Category</label>
        <input id="s-cat" className="input" required value={v.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Hair" />
      </div>
      <div>
        <label className="label" htmlFor="s-name">Service name</label>
        <input id="s-name" className="input" required value={v.name} onChange={(e) => set("name", e.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="s-desc">One-line description</label>
        <input id="s-desc" className="input" value={v.description} onChange={(e) => set("description", e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="s-dur">Duration (minutes)</label>
        <input id="s-dur" className="input" type="number" min={10} max={480} step={5} required value={v.durationMin}
          onChange={(e) => set("durationMin", Number(e.target.value))} />
      </div>
      <div>
        <label className="label" htmlFor="s-cap">Customers per slot</label>
        <input id="s-cap" className="input" type="number" min={1} max={50} required value={v.capacityPerSlot}
          onChange={(e) => set("capacityPerSlot", Number(e.target.value))} />
      </div>
      <div>
        <label className="label" htmlFor="s-price">Price (₹, taxes included)</label>
        <input id="s-price" className="input" type="number" min={0} required value={v.priceInr}
          onChange={(e) => set("priceInr", Number(e.target.value))} />
      </div>
      <div>
        <label className="label" htmlFor="s-ptype">Price type</label>
        <select id="s-ptype" className="input" value={v.priceType} onChange={(e) => set("priceType", e.target.value as "fixed" | "from")}>
          <option value="fixed">Fixed price</option>
          <option value="from">Starting price (&quot;from&quot;)</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="s-order">Menu order</label>
        <input id="s-order" className="input" type="number" value={v.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value))} />
      </div>
      <div className="flex items-end gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function ServicesPage() {
  const { storeId, q } = usePortal();
  const [list, setList] = useState<Service[] | null>(null);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(() => {
    if (storeId) api<Service[]>(`/api/portal/services?${q}`).then(setList).catch((e) => setMsg({ text: e.message, bad: true }));
  }, [storeId, q]);
  useEffect(load, [load]);

  async function save(v: Omit<Service, "id">, id?: number) {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/portal/services", { method: id ? "PATCH" : "POST", body: { ...v, id, store: storeId } });
      setEditing(null);
      setMsg({ text: id ? "Saved. New prices apply to new bookings only." : "Service added and open for booking." });
      load();
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  const categories = [...new Set((list ?? []).map((s) => s.category))];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Service menu</h1>
        <button className="btn-primary" onClick={() => setEditing("new")}>Add a service</button>
      </div>
      <p className="mt-1 text-sm text-muted">
        Customers see this menu before booking. Hiding a service stops new bookings; existing bookings stay.
      </p>
      {msg && <p role="status" className={`mt-3 text-sm ${msg.bad ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
      {editing === "new" && (
        <div className="card mt-4 p-4">
          <ServiceForm initial={blank} busy={busy} onSave={(v) => save(v)} onCancel={() => setEditing(null)} />
        </div>
      )}
      {!list && <p className="mt-6 text-sm text-muted">Loading…</p>}
      {list?.length === 0 && <p className="card mt-6 p-6 text-muted">No services yet. Add the first one.</p>}
      <div className="mt-6 space-y-6">
        {categories.map((cat) => (
          <section key={cat}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{cat}</h2>
            <ul className="card mt-2 divide-y divide-line">
              {list!.filter((s) => s.category === cat).map((s) => (
                <li key={s.id} className="p-4">
                  {editing === s.id ? (
                    <ServiceForm initial={s} busy={busy} onSave={(v) => save(v, s.id)} onCancel={() => setEditing(null)} />
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className={s.isActive ? "" : "opacity-60"}>
                        <p className="font-medium">
                          {s.name} {!s.isActive && <span className="ml-1 rounded-full bg-warn-soft px-2 py-0.5 text-xs">Hidden</span>}
                        </p>
                        <p className="text-sm text-muted">
                          {s.priceType === "from" ? "from " : ""}₹{s.priceInr.toLocaleString("en-IN")} · {s.durationMin} min · {s.capacityPerSlot} per slot
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button className="btn-ghost px-3 py-1.5" onClick={() => setEditing(s.id)}>Edit</button>
                        <button className="btn-ghost px-3 py-1.5" disabled={busy} onClick={() => save({ ...s, isActive: !s.isActive }, s.id)}>
                          {s.isActive ? "Hide" : "Show"}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
