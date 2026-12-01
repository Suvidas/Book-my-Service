import Link from "next/link";
import { notFound } from "next/navigation";
import { getService, getStore } from "@/lib/queries";
import { priceLabel } from "@/lib/booking";
import { BookingFlow } from "./booking-flow";

export const metadata = { title: "Book a time" };

export default async function BookPage({ params }: PageProps<"/salons/[id]/book/[serviceId]">) {
  const p = await params;
  const store = await getStore(Number(p.id));
  const service = store ? await getService(store.id, Number(p.serviceId)) : null;
  if (!store || !service) notFound();

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link href={`/salons/${store.id}`} className="text-sm text-muted hover:text-ink">
        ← {store.name}
      </Link>
      <div className="card mt-3 p-5">
        <p className="text-sm text-muted">{store.name}</p>
        <h1 className="text-2xl font-bold">{service.name}</h1>
        <p className="mt-1 text-sm">
          <span className="font-semibold">{priceLabel(service.priceInr, service.priceType)}</span>
          <span className="text-muted"> · {service.durationMin} min · pay at the salon</span>
        </p>
        {service.priceType === "from" && <p className="mt-1 text-xs text-muted">The salon confirms the final price.</p>}
      </div>
      <div className="mt-8">
        <BookingFlow storeId={store.id} serviceId={service.id} />
      </div>
    </div>
  );
}
