import { sql } from "drizzle-orm";
import { pgTable, serial, text, integer, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { memorialsTable } from "./memorials";

// Family notifications: summaries by default, live updates in funeral mode.
export const notificationsTable = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    memorialId: integer("memorial_id")
      .notNull()
      .references(() => memorialsTable.id, { onDelete: "cascade" }),
    // "dua_live" (one per dua: graveside duas, and every dua in funeral mode)
    // "dua_summary" (one row per page per UTC day, count incremented)
    type: text("type").notNull(),
    count: integer("count").notNull().default(1),
    // Where the latest dua came from: "page" | "nearby"
    source: text("source"),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull().defaultNow(),
    // For summaries: time of the latest dua in the period (moves forward on each increment).
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notifications_memorial_idx").on(t.memorialId, t.createdAt),
    // One summary row per page per day (upsert target).
    uniqueIndex("notifications_summary_day_idx")
      .on(t.memorialId, t.periodStart)
      .where(sql`type = 'dua_summary'`),
  ],
);

// Traction metrics. No personal data: device_hash is a salted hash.
export const eventsTable = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    // Deliberately not a foreign key: metrics outlive deleted pages.
    memorialId: integer("memorial_id"),
    deviceHash: text("device_hash"),
    source: text("source"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("events_name_created_idx").on(t.name, t.createdAt),
    index("events_memorial_idx").on(t.memorialId),
  ],
);

export type NotificationRow = typeof notificationsTable.$inferSelect;
export type EventRow = typeof eventsTable.$inferSelect;
