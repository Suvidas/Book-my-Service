"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { usePortal } from "../portal-shell";

type Person = { id: number; name: string; email: string; role: string; lastLoginAt: string | null };

export default function StaffPage() {
  const { storeId, q, user } = usePortal();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [form, setForm] = useState({ name: "", email: "", role: "staff" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(() => {
    if (storeId) api<Person[]>(`/api/portal/users?${q}`).then(setPeople).catch((e) => setMsg({ text: e.message, bad: true }));
  }, [storeId, q]);
  useEffect(load, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ emailStatus: string }>("/api/portal/users", { method: "POST", body: { ...form, store: storeId } });
      setMsg({
        text: r.emailStatus === "sent"
          ? `Invite sent to ${form.email}.`
          : `${form.name} is added, but the invite email couldn't be sent yet. They can use "Email me a login link" on the login page once email is set up.`,
        bad: r.emailStatus !== "sent",
      });
      setForm({ name: "", email: "", role: "staff" });
      load();
    } catch (err) {
      setMsg({ text: (err as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Person) {
    if (!window.confirm(`Remove ${p.name} from the portal?`)) return;
    try {
      await api(`/api/portal/users?id=${p.id}&${q}`, { method: "DELETE" });
      load();
    } catch (err) {
      setMsg({ text: (err as Error).message, bad: true });
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold">Staff</h1>
      <p className="mt-1 text-sm text-muted">Everyone gets their own login. Staff see bookings; managers can also edit the menu, hours and slots.</p>
      <ul className="card mt-4 divide-y divide-line">
        {people?.length === 0 && <li className="p-4 text-sm text-muted">No one yet.</li>}
        {people?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="font-medium">{p.name} <span className="ml-1 text-xs capitalize text-muted">{p.role}</span></p>
              <p className="text-sm text-muted">{p.email} · {p.lastLoginAt ? "has logged in" : "not logged in yet"}</p>
            </div>
            {p.id !== user.id && <button className="btn-ghost px-3 py-1.5" onClick={() => remove(p)}>Remove</button>}
          </li>
        ))}
      </ul>
      <form onSubmit={invite} className="card mt-6 grid gap-3 p-4 sm:grid-cols-3">
        <h2 className="font-semibold sm:col-span-3">Invite someone</h2>
        <div>
          <label className="label" htmlFor="i-name">Name</label>
          <input id="i-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="i-email">Email</label>
          <input id="i-email" className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="i-role">Role</label>
          <select id="i-role" className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="staff">Staff (bookings only)</option>
            <option value="manager">Manager</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <button className="btn-primary" disabled={busy}>{busy ? "Inviting…" : "Send invite"}</button>
        </div>
      </form>
      {msg && <p role="status" className={`mt-3 text-sm ${msg.bad ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
    </div>
  );
}
