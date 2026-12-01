"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { usePortal } from "../portal-shell";

const empty = { name: "", type: "salon", address: "", phone: "", email: "", lat: "", lng: "", managerName: "", managerEmail: "" };

export default function SalonsAdminPage() {
  const { user, stores } = usePortal();
  const router = useRouter();
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [editing, setEditing] = useState<{ id: number; phone: string; email: string } | null>(null);
  const set = (k: keyof typeof empty, v: string) => setF({ ...f, [k]: v });

  if (user.role !== "owner") return <p className="card p-6 text-muted">Only the owner can manage salons.</p>;

  async function locate() {
    setMsg(null);
    try {
      const r = await api<{ lat: number; lng: number; label: string }>(`/api/geocode?q=${encodeURIComponent(f.address)}`);
      setF({ ...f, lat: r.lat.toFixed(6), lng: r.lng.toFixed(6) });
      setMsg({ text: `Found: ${r.label}. Check the pin is right before saving.` });
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ id: number; emailStatus: string }>("/api/admin/stores", { method: "POST", body: f });
      try { localStorage.setItem("bms_store", String(r.id)); } catch {}
      setMsg({
        text: `Salon created with hours Mon–Sat 10:00–20:00. ${r.emailStatus === "sent" ? "The manager's invite is sent." : "The manager's invite email couldn't be sent yet; they can ask for a login link later."} Now add its services.`,
      });
      setF(empty);
      router.refresh();
    } catch (err) {
      setMsg({ text: (err as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  async function startEdit(id: number) {
    setMsg(null);
    try {
      const s = await api<{ phone: string; email: string }>(`/api/admin/stores?id=${id}`);
      setEditing({ id, phone: s.phone ?? "", email: s.email ?? "" });
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      await api("/api/admin/stores", { method: "PATCH", body: editing });
      setMsg({ text: editing.email ? `Saved. Booking emails for this salon go to ${editing.email}.` : "Saved. With no salon email, booking emails go to the salon's managers." });
      setEditing(null);
    } catch (err) {
      setMsg({ text: (err as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  async function toggle(id: number, isActive: boolean) {
    try {
      await api("/api/admin/stores", { method: "PATCH", body: { id, isActive } });
      router.refresh();
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    }
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-bold">Salons</h1>
      <ul className="card mt-4 divide-y divide-line">
        {stores.map((s) => (
          <li key={s.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">
                {s.name}
                {s.isDemo && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-xs">Demo</span>}
                {!s.isActive && <span className="ml-2 rounded-full bg-line px-2 py-0.5 text-xs">Hidden from customers</span>}
              </p>
              <div className="flex gap-2">
                <button className="btn-ghost px-3 py-1.5" onClick={() => startEdit(s.id)}>Edit contact</button>
                <button className="btn-ghost px-3 py-1.5" onClick={() => toggle(s.id, !s.isActive)}>
                  {s.isActive ? "Hide from customers" : "Show to customers"}
                </button>
              </div>
            </div>
            {editing?.id === s.id && (
              <form onSubmit={saveEdit} className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={`e-email-${s.id}`}>Salon email (gets booking emails)</label>
                  <input id={`e-email-${s.id}`} className="input" type="email" value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor={`e-phone-${s.id}`}>Salon phone (shown to customers)</label>
                  <input id={`e-phone-${s.id}`} className="input" value={editing.phone}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <button className="btn-primary" disabled={busy}>Save</button>
                  <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Hide the demo salons before launch.</p>

      <form onSubmit={create} className="card mt-8 grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Add a salon</h2>
        <div>
          <label className="label" htmlFor="a-name">Salon name</label>
          <input id="a-name" className="input" required value={f.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="a-type">Type</label>
          <select id="a-type" className="input" value={f.type} onChange={(e) => set("type", e.target.value)}>
            <option value="salon">Salon</option>
            <option value="spa">Spa</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="a-addr">Full address</label>
          <div className="flex gap-2">
            <input id="a-addr" className="input" required value={f.address} onChange={(e) => set("address", e.target.value)} />
            <button type="button" className="btn-ghost shrink-0" disabled={f.address.length < 5} onClick={locate}>Find on map</button>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="a-lat">Latitude</label>
          <input id="a-lat" className="input" required value={f.lat} onChange={(e) => set("lat", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="a-lng">Longitude</label>
          <input id="a-lng" className="input" required value={f.lng} onChange={(e) => set("lng", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="a-phone">Salon phone (shown to customers)</label>
          <input id="a-phone" className="input" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="a-email">Salon email (gets booking emails)</label>
          <input id="a-email" className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="a-mname">Manager&apos;s name</label>
          <input id="a-mname" className="input" required value={f.managerName} onChange={(e) => set("managerName", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="a-memail">Manager&apos;s email (their login)</label>
          <input id="a-memail" className="input" type="email" required value={f.managerEmail} onChange={(e) => set("managerEmail", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <button className="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create salon and invite manager"}</button>
        </div>
      </form>
      {msg && <p role="status" className={`mt-3 text-sm ${msg.bad ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
    </div>
  );
}
