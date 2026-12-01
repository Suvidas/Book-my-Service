# Book my Service

Customers find salons and spas within 10 km, browse the service menu and prices, and book a free time slot in under a minute, with no phone call and no account. Salons manage bookings, their menu, hours and slots in their own portal.

## What's in v1

**Customer website**
- Share location (or search by city, area or PIN code via OpenStreetMap) and see salons within 10 km, nearest first
- Salon menu by category with duration and price (fixed or "from")
- Pick a date (14 days ahead) and a time that still has room; up to 5 bookings per service per slot by default
- Confirmation on screen with a booking ID, Add to calendar, and Reschedule / Cancel right away; confirmation email to the customer
- The salon gets an email for every new, rescheduled and customer-cancelled booking (customer name and mobile only)
- Manage booking with booking ID + mobile number: reschedule or cancel up to 2 hours before

**Salon portal** (`/portal`)
- Email + password login, or a one-time login link by email
- Roles: owner (all salons), manager, staff (bookings only)
- Bookings for a day or the next 14 days; mark completed / no-show; cancel with a reason (customer is emailed)
- Service menu: add, edit, hide; price, duration, capacity per slot
- Weekly hours, weekly off day and holidays; block a slot or a whole day; change one slot's capacity
- Any change that affects booked customers lists them and asks first; confirmed bookings are never removed silently
- Staff invites; owner adds salons and invites their managers; change log

## Stack

Next.js 16 (App Router, TypeScript, Tailwind) on Vercel · PostgreSQL on Neon via Drizzle ORM · Resend for email · Vercel Cron refreshes slots nightly.

Overbooking is prevented in the database: a booking takes a place with a single conditional update (`booked_count < capacity`) inside a transaction, and a check constraint refuses `booked_count > capacity`.

## Environment variables

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Gmail address and its 16-letter app password; when set, all email goes through Gmail (about 500 a day, any recipient) |
| `RESEND_API_KEY` | Resend API key, used only when Gmail isn't set |
| `EMAIL_FROM` | Sender, e.g. `Book my Service <bookings@yourdomain.com>` (until a domain is verified, `onboarding@resend.dev` can only email the Resend account owner) |
| `OWNER_EMAIL` | Owner's login email, used by the seed script |
| `SESSION_SECRET` | Long random string for signing portal sessions |
| `CRON_SECRET` | Random string; Vercel Cron sends it to `/api/cron/slots` |

## Run locally

```bash
npm install
cp .env.example .env   # fill in the values
npm run db:push        # create tables
npm run db:seed        # owner account + 3 demo salons in Mumbai
npm run dev
```

The demo salons are marked "Demo". Hide them from customers in **Portal → Salons** before launch.
