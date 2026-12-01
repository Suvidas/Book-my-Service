import { ManageBooking } from "./manage-booking";

export const metadata = { title: "Manage booking" };

export default async function ManagePage({ searchParams }: PageProps<"/manage">) {
  const sp = await searchParams;
  const id = typeof sp.id === "string" ? sp.id : "";
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-2xl font-bold">Manage your booking</h1>
      <p className="mt-1 text-sm text-muted">
        Enter your booking ID and the mobile number you booked with. You can reschedule or cancel up to 2 hours before.
      </p>
      <div className="mt-6">
        <ManageBooking initialId={id} />
      </div>
    </div>
  );
}
