"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function LocateForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [locating, setLocating] = useState(false);
  const [showSearch, setShowSearch] = useState(compact);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function go(lat: number, lng: number, label?: string) {
    const p = new URLSearchParams({ lat: lat.toFixed(5), lng: lng.toFixed(5) });
    if (label) p.set("near", label);
    router.push(`/salons?${p}`);
  }

  function useMyLocation() {
    setMessage(null);
    if (!navigator.geolocation) {
      setShowSearch(true);
      setMessage("Your browser can't share location. Search by area or PIN code instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => go(pos.coords.latitude, pos.coords.longitude),
      () => {
        setLocating(false);
        setShowSearch(true);
        setMessage("We couldn't get your location. Search by city, area or PIN code instead.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setSearching(true);
    try {
      const r = await api<{ lat: number; lng: number; label: string }>(`/api/geocode?q=${encodeURIComponent(query)}`);
      go(r.lat, r.lng, query.trim());
    } catch (err) {
      setMessage((err as Error).message);
      setSearching(false);
    }
  }

  return (
    <div className="space-y-4">
      {!compact && (
        <button type="button" className="btn-primary w-full sm:w-auto px-6 py-3 text-base" onClick={useMyLocation} disabled={locating}>
          {locating ? "Finding you…" : "Find salons near me"}
        </button>
      )}
      {!showSearch && !compact && (
        <button type="button" className="block text-sm text-muted underline underline-offset-4" onClick={() => setShowSearch(true)}>
          Or search by area or PIN code
        </button>
      )}
      {showSearch && (
        <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row" aria-label="Search by area">
          <label htmlFor="area" className="sr-only">
            City, area or PIN code
          </label>
          <input
            id="area"
            className="input sm:max-w-sm"
            placeholder="e.g. Bandra West or 400050"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            minLength={3}
            required
          />
          <button className="btn-ghost" disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </button>
        </form>
      )}
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}
