/**
 * Seed the owner account and three clearly-marked demo salons in Mumbai.
 * Safe to run more than once: it skips anything that already exists.
 *   npm run db:seed
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { salonUsers, services, storeHours, stores } from "../src/db/schema";
import { generateSlots } from "../src/lib/slots";

type Menu = { category: string; name: string; description: string; durationMin: number; priceInr: number; priceType?: "fixed" | "from"; capacityPerSlot?: number }[];

const salonMenu: Menu = [
  { category: "Hair", name: "Haircut (men)", description: "Wash, cut and style", durationMin: 30, priceInr: 300 },
  { category: "Hair", name: "Haircut (women)", description: "Consultation, wash, cut and blow-dry", durationMin: 45, priceInr: 600 },
  { category: "Hair", name: "Hair spa", description: "Deep-conditioning treatment and head massage", durationMin: 60, priceInr: 1200 },
  { category: "Hair", name: "Global hair colour", description: "Single colour, root to tip; final price depends on length", durationMin: 120, priceInr: 2500, priceType: "from" },
  { category: "Skin", name: "Clean-up", description: "Cleanse, scrub, steam and mask", durationMin: 45, priceInr: 800 },
  { category: "Skin", name: "Facial", description: "Full facial with massage", durationMin: 60, priceInr: 1500 },
  { category: "Hands and feet", name: "Manicure", description: "Nail shaping, cuticle care and polish", durationMin: 45, priceInr: 700 },
  { category: "Hands and feet", name: "Pedicure", description: "Soak, scrub, nail care and polish", durationMin: 60, priceInr: 900 },
  { category: "Spa", name: "Full-body massage", description: "Relaxing oil massage", durationMin: 60, priceInr: 2500, capacityPerSlot: 2 },
];

const spaMenu: Menu = [
  { category: "Massage", name: "Swedish massage", description: "Light-pressure full-body massage", durationMin: 60, priceInr: 2800, capacityPerSlot: 3 },
  { category: "Massage", name: "Deep-tissue massage", description: "Firm pressure for tight muscles", durationMin: 60, priceInr: 3200, capacityPerSlot: 3 },
  { category: "Massage", name: "Foot reflexology", description: "Pressure-point foot massage", durationMin: 30, priceInr: 1200 },
  { category: "Body", name: "Body polish", description: "Full-body scrub and moisturising wrap", durationMin: 60, priceInr: 3000, capacityPerSlot: 2 },
  { category: "Skin", name: "Hydrating facial", description: "Cleanse, hydrate and massage", durationMin: 60, priceInr: 2200 },
  { category: "Hands and feet", name: "Spa pedicure", description: "Soak, scrub, massage and polish", durationMin: 60, priceInr: 1400 },
];

const demoSalons = [
  {
    name: "Demo · Bandra Hair & Beauty",
    type: "salon",
    address: "Hill Road, Bandra West, Mumbai 400050",
    lat: 19.0544,
    lng: 72.834,
    // Tuesday off, 10:00–20:00 other days
    hours: [0, 1, 2, 3, 4, 5, 6].map((wd) => (wd === 2 ? null : ["10:00", "20:00"])),
    menu: salonMenu,
  },
  {
    name: "Demo · Andheri Glow Studio",
    type: "salon",
    address: "Lokhandwala Complex, Andheri West, Mumbai 400053",
    lat: 19.1424,
    lng: 72.824,
    hours: [0, 1, 2, 3, 4, 5, 6].map(() => ["09:00", "21:00"]),
    menu: salonMenu,
  },
  {
    name: "Demo · Powai Lakeside Spa",
    type: "spa",
    address: "Hiranandani Gardens, Powai, Mumbai 400076",
    lat: 19.1176,
    lng: 72.9087,
    // Monday off
    hours: [0, 1, 2, 3, 4, 5, 6].map((wd) => (wd === 1 ? null : ["10:00", "21:00"])),
    menu: spaMenu,
  },
] as const;

async function main() {
  const ownerEmail = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
  if (ownerEmail) {
    const [owner] = await db.select().from(salonUsers).where(eq(salonUsers.email, ownerEmail));
    if (!owner) {
      await db.insert(salonUsers).values({ name: "Suvanjita Das", email: ownerEmail, role: "owner" });
      console.log("Owner account created:", ownerEmail);
    } else console.log("Owner account exists");
  }

  for (const s of demoSalons) {
    const [existing] = await db.select({ id: stores.id }).from(stores).where(eq(stores.name, s.name));
    if (existing) {
      const n = await generateSlots(existing.id); // tops up any missing slots
      console.log(`Exists: ${s.name} (slots checked: ${n})`);
      continue;
    }
    const [store] = await db
      .insert(stores)
      .values({ name: s.name, type: s.type, address: s.address, lat: s.lat, lng: s.lng, phone: "", email: "", isDemo: true })
      .returning();
    await db.insert(storeHours).values(
      s.hours.map((h, wd) => ({ storeId: store.id, weekday: wd, openTime: h ? h[0] : null, closeTime: h ? h[1] : null })),
    );
    await db.insert(services).values(
      s.menu.map((m, i) => ({
        storeId: store.id,
        category: m.category,
        name: m.name,
        description: m.description,
        durationMin: m.durationMin,
        priceInr: m.priceInr,
        priceType: m.priceType ?? "fixed",
        capacityPerSlot: m.capacityPerSlot ?? 5,
        sortOrder: i,
      })),
    );
    const n = await generateSlots(store.id);
    console.log(`Created ${s.name} with ${s.menu.length} services and ${n} slots`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
