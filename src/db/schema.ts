import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  date,
  time,
  numeric,
  jsonb,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const stores = pgTable("stores", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().default("salon"), // salon | spa
  address: text("address").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  whatsappNumber: text("whatsapp_number"),
  lat: numeric("lat", { precision: 9, scale: 6, mode: "number" }).notNull(),
  lng: numeric("lng", { precision: 9, scale: 6, mode: "number" }).notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// One row per weekday (holidayDate null) or per holiday (weekday null).
export const storeHours = pgTable(
  "store_hours",
  {
    id: serial("id").primaryKey(),
    storeId: integer("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    weekday: integer("weekday"), // 0 = Sunday … 6 = Saturday
    openTime: time("open_time"), // null = closed that day
    closeTime: time("close_time"),
    holidayDate: date("holiday_date", { mode: "string" }),
  },
  (t) => [index("store_hours_store_idx").on(t.storeId)],
);

export const services = pgTable(
  "services",
  {
    id: serial("id").primaryKey(),
    storeId: integer("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    durationMin: integer("duration_min").notNull(),
    priceInr: integer("price_inr").notNull(),
    priceType: text("price_type").notNull().default("fixed"), // fixed | from
    capacityPerSlot: integer("capacity_per_slot").notNull().default(5),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("services_store_idx").on(t.storeId)],
);

export const slots = pgTable(
  "slots",
  {
    id: serial("id").primaryKey(),
    storeId: integer("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    serviceId: integer("service_id").notNull().references(() => services.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
    capacity: integer("capacity").notNull(),
    bookedCount: integer("booked_count").notNull().default(0),
    isBlocked: boolean("is_blocked").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("slots_service_date_start_uq").on(t.serviceId, t.date, t.startTime),
    index("slots_lookup_idx").on(t.storeId, t.serviceId, t.date),
    check("slots_capacity_ck", sql`${t.bookedCount} >= 0 AND ${t.bookedCount} <= ${t.capacity}`),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    slotId: integer("slot_id").notNull().references(() => slots.id),
    storeId: integer("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    serviceId: integer("service_id").notNull().references(() => services.id),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    priceInr: integer("price_inr").notNull(),
    status: text("status").notNull().default("confirmed"), // confirmed | cancelled | completed | no_show
    cancelledBy: text("cancelled_by"), // customer | salon
    cancelReason: text("cancel_reason"),
    rescheduledFrom: integer("rescheduled_from"),
    emailStatus: text("email_status"), // sent | failed | skipped
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [index("bookings_store_idx").on(t.storeId), index("bookings_slot_idx").on(t.slotId)],
);

export const salonUsers = pgTable("salon_users", {
  id: serial("id").primaryKey(),
  storeId: integer("store_id").references(() => stores.id, { onDelete: "cascade" }), // null for owner
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").notNull(), // owner | manager | staff
  passwordHash: text("password_hash"),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loginTokens = pgTable("login_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => salonUsers.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const changeLog = pgTable("change_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  storeId: integer("store_id"),
  action: text("action").notNull(),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Store = typeof stores.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Slot = typeof slots.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type SalonUser = typeof salonUsers.$inferSelect;
