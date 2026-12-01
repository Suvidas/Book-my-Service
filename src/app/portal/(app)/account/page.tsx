"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { usePortal } from "../portal-shell";

export default function AccountPage() {
  return (
    <Suspense>
      <AccountForm />
    </Suspense>
  );
}

function AccountForm() {
  const { user } = usePortal();
  const welcome = useSearchParams().get("welcome") === "1";
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) {
      setMsg({ text: "The two passwords don't match.", bad: true });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/portal/password", { method: "POST", body: { password: pw } });
      setMsg({ text: "Password saved. Next time you can log in with it." });
      setPw("");
      setPw2("");
    } catch (err) {
      setMsg({ text: (err as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-sm">
      {welcome && (
        <p className="mb-4 rounded-lg bg-accent-soft px-4 py-3 text-sm">
          Welcome, {user.name.split(" ")[0]}! Set a password so you can log in without a link next time.
        </p>
      )}
      <h1 className="text-xl font-bold">Account</h1>
      <p className="mt-1 text-sm text-muted">{user.email}</p>
      <form onSubmit={save} className="card mt-4 space-y-3 p-4">
        <div>
          <label className="label" htmlFor="pw">New password</label>
          <input id="pw" className="input" type="password" autoComplete="new-password" minLength={8} required value={pw}
            onChange={(e) => setPw(e.target.value)} />
          <p className="mt-1 text-xs text-muted">At least 8 characters.</p>
        </div>
        <div>
          <label className="label" htmlFor="pw2">Type it again</label>
          <input id="pw2" className="input" type="password" autoComplete="new-password" minLength={8} required value={pw2}
            onChange={(e) => setPw2(e.target.value)} />
        </div>
        <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
        {msg && <p role="status" className={`text-sm ${msg.bad ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
      </form>
    </div>
  );
}
