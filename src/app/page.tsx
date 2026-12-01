import { LocateForm } from "@/components/locate-form";

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:py-20">
      <p className="text-sm font-semibold uppercase tracking-wider text-accent">Salons and spas near you</p>
      <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        Book a haircut, facial or massage in under a minute.
      </h1>
      <p className="mt-4 max-w-xl text-lg text-muted">
        See the nearest salons within 10 km, check their menu and prices, and pick a free time. No phone calls, no
        account. You pay at the salon.
      </p>
      <div className="mt-8">
        <LocateForm />
      </div>

      <ol className="mt-16 grid gap-4 sm:grid-cols-3">
        {[
          ["Share your location", "We list salons within 10 km, nearest first."],
          ["Pick a service and time", "See the full menu with prices and the times that still have room."],
          ["Get your booking ID", "It shows on screen and arrives by email. Change it up to 2 hours before."],
        ].map(([title, body], i) => (
          <li key={title} className="card p-5">
            <span className="text-sm font-semibold text-accent">Step {i + 1}</span>
            <h2 className="mt-1 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
