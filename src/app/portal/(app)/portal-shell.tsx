"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { SessionUser } from "@/lib/auth";

type StoreItem = { id: number; name: string; isDemo: boolean; isActive: boolean };
type Ctx = { user: SessionUser; stores: StoreItem[]; storeId: number | null; q: string; isManager: boolean };

const PortalCtx = createContext<Ctx | null>(null);

export function usePortal() {
  const c = useContext(PortalCtx);
  if (!c) throw new Error("usePortal outside PortalShell");
  return c;
}

export function PortalShell({ user, stores, children }: { user: SessionUser; stores: StoreItem[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [storeId, setStoreId] = useState<number | null>(user.role === "owner" ? null : user.storeId);

  useEffect(() => {
    if (user.role !== "owner") return;
    let saved: number | null = null;
    try {
      saved = Number(localStorage.getItem("bms_store")) || null;
    } catch {}
    // Restoring the owner's last-picked salon from browser storage after mount (not available during SSR).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStoreId(stores.find((s) => s.id === saved)?.id ?? stores[0]?.id ?? null);
  }, [user.role, stores]);

  function pick(id: number) {
    setStoreId(id);
    try {
      localStorage.setItem("bms_store", String(id));
    } catch {}
  }

  async function logout() {
    await api("/api/portal/logout", { method: "POST" }).catch(() => {});
    router.push("/portal/login");
    router.refresh();
  }

  const isManager = user.role === "owner" || user.role === "manager";
  const nav = [
    { href: "/portal", label: "Bookings" },
    ...(isManager
      ? [
          { href: "/portal/services", label: "Services" },
          { href: "/portal/hours", label: "Hours" },
          { href: "/portal/slots", label: "Slots" },
          { href: "/portal/staff", label: "Staff" },
        ]
      : []),
    ...(user.role === "owner" ? [{ href: "/portal/salons", label: "Salons" }] : []),
    { href: "/portal/account", label: "Account" },
  ];
  const q = user.role === "owner" && storeId ? `store=${storeId}` : "";
  const current = stores.find((s) => s.id === storeId);

  return (
    <PortalCtx.Provider value={{ user, stores, storeId, q, isManager }}>
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">
              {user.name} · <span className="capitalize">{user.role}</span>
            </p>
            {user.role === "owner" ? (
              <label className="flex items-center gap-2 text-sm">
                <span className="sr-only">Salon</span>
                <select className="input py-1.5 font-semibold" value={storeId ?? ""} onChange={(e) => pick(Number(e.target.value))}>
                  {stores.length === 0 && <option value="">No salons yet</option>}
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.isActive ? "" : " (hidden)"}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="font-semibold">{current?.name}</p>
            )}
          </div>
          <button className="text-sm text-muted hover:text-ink" onClick={logout}>
            Log out
          </button>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4" aria-label="Portal">
          {nav.map((n) => {
            const active = n.href === "/portal" ? pathname === "/portal" : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href}
                className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${active ? "border-accent font-semibold text-ink" : "border-transparent text-muted hover:text-ink"}`}>
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-8">
        {storeId || pathname.startsWith("/portal/salons") || pathname.startsWith("/portal/account") ? (
          children
        ) : (
          <p className="card p-6 text-muted">
            {user.role === "owner" ? (
              <>
                No salon selected. <Link href="/portal/salons" className="underline">Add a salon</Link> to get started.
              </>
            ) : (
              "Loading…"
            )}
          </p>
        )}
      </div>
    </PortalCtx.Provider>
  );
}

/** Shows confirmed customers affected by a change and asks to go ahead. */
export function AffectedList({
  message,
  affected,
  onConfirm,
  onCancel,
  busy,
}: {
  message: string;
  affected: { bookingId: string; name: string; phone: string; service: string; date: string; time: string }[];
  onConfirm?: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <div role="alertdialog" className="rounded-xl border border-line bg-warn-soft p-4 text-sm">
      <p className="font-semibold">{message}</p>
      <ul className="mt-2 space-y-1">
        {affected.map((a) => (
          <li key={a.bookingId} className="tabular-nums">
            {a.bookingId} · {a.date} {a.time} · {a.service} · {a.name} ·{" "}
            <a href={`tel:${a.phone}`} className="underline">
              {a.phone}
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {onConfirm && (
          <button className="btn-primary" disabled={busy} onClick={onConfirm}>
            Go ahead, keep their bookings
          </button>
        )}
        <button className="btn-ghost" onClick={onCancel}>
          Don&apos;t change
        </button>
      </div>
    </div>
  );
}
