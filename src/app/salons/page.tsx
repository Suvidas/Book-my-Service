import Link from "next/link";
import type { Metadata } from "next";
import { nearbyStores } from "@/lib/queries";
import { isValidLatLng, SEARCH_RADIUS_KM } from "@/lib/geo";
import { LocateForm } from "@/components/locate-form";

export const metadata: Metadata = { title: "Salons near you" };

type SalonCard = Awaited<ReturnType<typeof nearbyStores>>["stores"][number];

function Card({ s }: { s: SalonCard }) {
  return (
    <li>
      <Link href={`/salons/${s.id}`} className="card flex flex-col gap-2 p-5 transition hover:border-accent">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold">{s.name}</h2>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{s.distanceKm} km</span>
        </div>
        <p className="text-sm text-muted">{s.address}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium capitalize">{s.type}</span>
          {s.isDemo && <span className="rounded-full bg-warn-soft px-2 py-0.5 font-medium">Demo salon</span>}
          <span className="text-muted">{s.todayHours ? `Open today ${s.todayHours}` : "Closed today"}</span>
          {s.startingPrice !== null && (
            <span className="text-muted">· from ₹{s.startingPrice.toLocaleString("en-IN")}</span>
          )}
        </div>
      </Link>
    </li>
  );
}

export default async function SalonsPage({ searchParams }: PageProps<"/salons">) {
  const sp = await searchParams;
  const lat = Number(sp.lat);
  const lng = Number(sp.lng);
  const near = typeof sp.near === "string" ? sp.near : null;

  if (!sp.lat || !sp.lng || !isValidLatLng(lat, lng)) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <h1 className="text-2xl font-bold">Where are you?</h1>
        <p className="mt-2 text-muted">Share your location or search by area to see salons near you.</p>
        <div className="mt-6">
          <LocateForm />
        </div>
      </div>
    );
  }

  const { stores, nearestOutside } = await nearbyStores(lat, lng);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-bold">
        {stores.length ? `${stores.length} salon${stores.length === 1 ? "" : "s"} near ${near ?? "you"}` : "No salons near you yet"}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {stores.length
          ? `Within ${SEARCH_RADIUS_KM} km, nearest first.`
          : `There are no salons on Book my Service within ${SEARCH_RADIUS_KM} km${near ? ` of ${near}` : ""}. Here are the nearest ones.`}
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {(stores.length ? stores : nearestOutside).map((s) => (
          <Card key={s.id} s={s} />
        ))}
      </ul>
      <div className="mt-10 border-t border-line pt-6">
        <p className="mb-3 text-sm font-medium">Search somewhere else</p>
        <LocateForm compact />
      </div>
    </div>
  );
}
