import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore, storeMenu } from "@/lib/queries";
import { hoursOn, loadHours } from "@/lib/slots";
import { hhmm, todayIST } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/salons/[id]">) {
  const store = await getStore(Number((await params).id));
  return { title: store?.name ?? "Salon" };
}

export default async function SalonPage({ params }: PageProps<"/salons/[id]">) {
  const id = Number((await params).id);
  const store = Number.isInteger(id) ? await getStore(id) : null;
  if (!store) notFound();
  const [menu, hours] = await Promise.all([storeMenu(store.id), loadHours(store.id)]);
  const today = hoursOn(hours, todayIST());
  const categories = [...new Set(menu.map((m) => m.category))];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/salons" className="text-sm text-muted hover:text-ink">
        ← Back
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="text-3xl font-bold tracking-tight">{store.name}</h1>
        {store.isDemo && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium">Demo salon</span>}
      </div>
      <p className="mt-2 text-muted">{store.address}</p>
      <p className="mt-1 text-sm text-muted">
        {today ? `Open today ${hhmm(today.open)}–${hhmm(today.close)}` : "Closed today"}
        {store.phone && ` · ${store.phone}`}
      </p>

      {menu.length === 0 ? (
        <p className="card mt-8 p-6 text-muted">This salon hasn&apos;t added its services yet.</p>
      ) : (
        <div className="mt-8 space-y-8">
          {categories.map((cat) => (
            <section key={cat}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{cat}</h2>
              <ul className="mt-3 divide-y divide-line card">
                {menu
                  .filter((m) => m.category === cat)
                  .map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <p className="font-medium">{m.name}</p>
                        {m.description && <p className="text-sm text-muted">{m.description}</p>}
                        <p className="mt-1 text-sm">
                          <span className="font-semibold">{m.priceLabel}</span>
                          <span className="text-muted"> · {m.durationMin} min</span>
                        </p>
                        {m.priceType === "from" && (
                          <p className="text-xs text-muted">The salon confirms the final price.</p>
                        )}
                      </div>
                      <Link href={`/salons/${store.id}/book/${m.id}`} className="btn-primary shrink-0">
                        Book
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="mt-8 text-xs text-muted">Prices include taxes. You pay at the salon.</p>
    </div>
  );
}
