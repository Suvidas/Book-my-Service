"use client";

import { downloadIcs } from "@/lib/client";
import { dateLabel, timeLabel } from "./slot-picker";

export type BookingInfo = {
  bookingId: string;
  status: string;
  name: string;
  salon: string;
  address: string;
  salonPhone: string;
  service: string;
  priceLabel: string;
  date: string;
  time: string;
  endTime: string;
  canChange: boolean;
  emailStatus?: string | null;
};

export function BookingSummary({ b, heading }: { b: BookingInfo; heading?: string }) {
  return (
    <div className="card overflow-hidden">
      <div className="bg-accent px-5 py-4 text-accent-ink">
        <p className="text-sm">{heading ?? "Booking ID"}</p>
        <p className="font-mono text-3xl font-bold tracking-wide">{b.bookingId}</p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-5 text-sm">
        <dt className="text-muted">Salon</dt>
        <dd className="font-medium">{b.salon}</dd>
        <dt className="text-muted">Address</dt>
        <dd>{b.address}</dd>
        <dt className="text-muted">Service</dt>
        <dd className="font-medium">{b.service}</dd>
        <dt className="text-muted">Price</dt>
        <dd>{b.priceLabel} (pay at the salon)</dd>
        <dt className="text-muted">When</dt>
        <dd className="font-medium">
          {dateLabel(b.date)}, {timeLabel(b.time)}
        </dd>
        <dt className="text-muted">Status</dt>
        <dd className="capitalize">{b.status.replace("_", "-")}</dd>
      </dl>
      {b.status === "confirmed" && (
        <div className="border-t border-line px-5 py-4">
          <button type="button" className="btn-ghost" onClick={() => downloadIcs(b)}>
            Add to calendar
          </button>
        </div>
      )}
    </div>
  );
}
