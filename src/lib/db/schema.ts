import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  primaryKey,
  unique,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["buyer", "organiser", "admin"]);
export const eventStatusEnum = pgEnum("event_status", ["draft", "published", "cancelled", "ended"]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().unique(),
  displayName: text("display_name"),
  phone: text("phone"),
  role: userRoleEnum("role").notNull().default("buyer"),
  isPlatformOwner: boolean("is_platform_owner").notNull().default(false),
  appearance: text("appearance").notNull().default("system"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id").notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    status: eventStatusEnum("status").notNull().default("draft"),
    capacity: integer("capacity"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    fixedQr: boolean("fixed_qr").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.organizerId, t.slug)],
);

export const workerHeartbeats = pgTable("worker_heartbeats", {
  id: uuid("id").primaryKey().defaultRandom(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  source: text("source").notNull().default("minute_worker"),
  metadata: jsonb("metadata").notNull().default({}),
});

export const outboxMessages = pgTable("outbox_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  channel: text("channel").notNull(),
  templateId: text("template_id"),
  payload: jsonb("payload").notNull().default({}),
  status: text("status").notNull().default("pending"),
  tries: integer("tries").notNull().default(0),
  nextTryAt: timestamp("next_try_at", { withTimezone: true }),
  leaseOwner: text("lease_owner"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    action: text("action").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.action, t.windowStart] })],
);