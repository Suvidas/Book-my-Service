import { Resend } from "resend";
import nodemailer from "nodemailer";
import { prettyDate, prettyTime } from "./time";

// Gmail (SMTP with an app password) is used when GMAIL_USER and GMAIL_APP_PASSWORD are set:
// it can email anyone, about 500 a day. Otherwise Resend, which without a verified domain
// only delivers to the Resend account's own address.
const gmailUser = process.env.GMAIL_USER?.trim();
const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
const gmail =
  gmailUser && gmailPass
    ? nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: gmailUser, pass: gmailPass } })
    : null;
const resend = !gmail && process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM = gmail
  ? `Book my Service <${gmailUser}>`
  : process.env.EMAIL_FROM || "Book my Service <onboarding@resend.dev>";

export type EmailResult = "sent" | "failed" | "skipped";

async function send(to: string, subject: string, html: string, text: string): Promise<EmailResult> {
  if (gmail) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await gmail.sendMail({ from: FROM, to, subject, html, text });
        return "sent";
      } catch (e) {
        console.error(`[email] gmail attempt ${attempt} failed:`, (e as Error).message);
        // Wrong credentials won't fix themselves on retry.
        if ((e as { code?: string }).code === "EAUTH") break;
      }
    }
    return "failed";
  }
  if (!resend) {
    console.warn("[email] no email provider configured; email skipped:", subject);
    return "skipped";
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { error } = await resend.emails.send({ from: FROM, to, subject, html, text });
      if (!error) return "sent";
      console.error(`[email] attempt ${attempt} failed:`, error.message);
      // Validation errors (e.g. unverified domain) won't succeed on retry.
      if ("statusCode" in error && (error as { statusCode?: number }).statusCode === 403) break;
    } catch (e) {
      console.error(`[email] attempt ${attempt} threw:`, e);
    }
  }
  return "failed";
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, body: string) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c1917">
  <p style="font-size:13px;color:#57534e;margin:0 0 16px">Book my Service</p>
  <h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>${body}
  <p style="font-size:12px;color:#78716c;margin-top:24px">You can reschedule or cancel up to 2 hours before your booking.</p></div>`;
}

export type BookingEmailInfo = {
  to: string;
  name: string;
  code: string;
  salon: string;
  address: string;
  service: string;
  priceLabel: string;
  date: string;
  time: string;
  manageUrl: string;
};

function details(b: BookingEmailInfo) {
  const rows: [string, string][] = [
    ["Booking ID", b.code],
    ["Salon", b.salon],
    ["Address", b.address],
    ["Service", b.service],
    ["Price", b.priceLabel],
    ["When", `${prettyDate(b.date)}, ${prettyTime(b.time)}`],
  ];
  const html = `<table style="border-collapse:collapse;font-size:14px">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#57534e">${k}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`,
    )
    .join("")}</table>
  <p style="margin-top:20px"><a href="${b.manageUrl}" style="background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Manage booking</a></p>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n") + `\n\nManage booking: ${b.manageUrl}`;
  return { html, text };
}

export function sendBookingConfirmation(b: BookingEmailInfo) {
  const d = details(b);
  return send(b.to, `Booked: ${b.service} at ${b.salon} (${b.code})`, layout(`You're booked, ${b.name}`, d.html), d.text);
}

export function sendRescheduleConfirmation(b: BookingEmailInfo) {
  const d = details(b);
  return send(b.to, `Moved: ${b.service} at ${b.salon} (${b.code})`, layout("Your booking has a new time", d.html), d.text);
}

export function sendCancellation(b: BookingEmailInfo, bySalon: boolean, reason?: string | null) {
  const d = details(b);
  const lead = bySalon
    ? `<p>${esc(b.salon)} had to cancel this booking${reason ? `: ${esc(reason)}` : "."}</p>`
    : "<p>Your booking is cancelled.</p>";
  return send(b.to, `Cancelled: ${b.service} at ${b.salon} (${b.code})`, layout("Booking cancelled", lead + d.html), d.text);
}

export function sendLoginLink(to: string, name: string, url: string, invited: boolean) {
  const title = invited ? "You're invited to the Book my Service salon portal" : "Your login link";
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c1917">
  <h1 style="font-size:20px">${esc(title)}</h1><p>Hi ${esc(name)}, this link logs you in to the salon portal. It works once and expires in 30 minutes.</p>
  <p><a href="${url}" style="background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Log in</a></p>
  <p style="font-size:12px;color:#78716c">If you didn't ask for this, ignore this email.</p></div>`;
  return send(to, title, html, `${title}\n\nLog in: ${url}\n\nThe link works once and expires in 30 minutes.`);
}

export type SalonEmailInfo = {
  code: string;
  salon: string;
  customer: string;
  phone: string;
  service: string;
  priceLabel: string;
  date: string;
  time: string;
  portalUrl: string;
  previous?: { date: string; time: string };
  /** Set when the salon (not the customer) cancelled; shown with its reason. */
  salonReason?: string | null;
  /** True for the owner's copy: the subject names the salon. */
  forOwner?: boolean;
};

/** Tell the salon about a new, moved or customer-cancelled booking (name + mobile only, never the email). */
export function sendSalonNotice(to: string, kind: "new" | "rescheduled" | "cancelled", s: SalonEmailInfo) {
  const when = `${prettyDate(s.date)}, ${prettyTime(s.time)}`;
  const base =
    kind === "new" ? `New booking: ${s.service}, ${when}` : kind === "rescheduled" ? `Booking moved: ${s.service}, now ${when}` : `Booking cancelled: ${s.service}, ${when}`;
  const title = s.forOwner ? `${base} · ${s.salon}` : base;
  const rows: [string, string][] = [
    ["Booking ID", s.code],
    ["Customer", s.customer],
    ["Mobile", s.phone],
    ["Service", s.service],
    ["Price", s.priceLabel],
    [kind === "rescheduled" ? "New time" : "When", when],
    ...(kind === "rescheduled" && s.previous ? ([["Was", `${prettyDate(s.previous.date)}, ${prettyTime(s.previous.time)}`]] as [string, string][]) : []),
  ];
  const lead =
    kind === "new"
      ? "A customer booked through Book my Service."
      : kind === "rescheduled"
        ? "The customer moved this booking to a new time."
        : s.salonReason !== undefined
          ? `The salon cancelled this booking${s.salonReason ? `: ${esc(s.salonReason)}` : ""}. The customer has been emailed.`
          : "The customer cancelled this booking; the place is free again.";
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c1917">
  <p style="font-size:13px;color:#57534e;margin:0 0 16px">Book my Service · ${esc(s.salon)}</p>
  <h1 style="font-size:20px;margin:0 0 8px">${esc(title)}</h1><p>${lead}</p>
  <table style="border-collapse:collapse;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#57534e">${k}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`)
    .join("")}</table>
  <p style="margin-top:20px"><a href="${s.portalUrl}" style="background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open salon portal</a></p></div>`;
  const text = `${title}\n${lead}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nSalon portal: ${s.portalUrl}`;
  return send(to, title, html, text);
}
