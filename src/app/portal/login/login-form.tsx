"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkError ? "That login link has expired or was already used. Ask for a new one." : null);
  const [sent, setSent] = useState<string | null>(null);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/portal/login", { method: "POST", body: { email, password } });
      router.push("/portal");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function sendLink() {
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter your email first, then ask for a link.");
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/portal/login-link", { method: "POST", body: { email } });
      setSent(r.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={login} className="card space-y-4 p-5">
      <div>
        <label htmlFor="email" className="label">
          Email
        </label>
        <input id="email" className="input" type="email" autoComplete="email" required value={email}
          onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <input id="password" className="input" type="password" autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {sent && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm">{sent}</p>}
      <button className="btn-primary w-full" disabled={busy || !password}>
        Log in
      </button>
      <button type="button" className="btn-ghost w-full" disabled={busy} onClick={sendLink}>
        Email me a login link instead
      </button>
      <p className="text-xs text-muted">New to the portal? Use the invite link we emailed you, then set a password.</p>
    </form>
  );
}
