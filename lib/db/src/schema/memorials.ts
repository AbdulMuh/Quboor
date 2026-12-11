import {
  pgTable,
  serial,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { cemeteriesTable } from "./cemeteries";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export interface MemorialCauseRecord {
  name: string;
  url: string;
}

export const memorialsTable = pgTable("memorials", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  fullName: text("full_name").notNull().default(""),
  pronoun: text("pronoun").notNull().default("male"),
  birthYear: integer("birth_year"),
  passingYear: integer("passing_year"),
  birthDate: text("birth_date"),
  passingDate: text("passing_date"),
  relationship: text("relationship"),
  tribute: text("tribute"),
  photoUrl: text("photo_url"),
  photoCropX: real("photo_crop_x").notNull().default(50),
  photoCropY: real("photo_crop_y").notNull().default(50),
  photoZoom: real("photo_zoom").notNull().default(1),
  causes: jsonb("causes").$type<MemorialCauseRecord[]>().notNull().default([]),
  // "funeral" (days 0-3) or "memorial" (after). Seeded pages are memorials.
  mode: text("mode").notNull().default("memorial"),
  // draft | pending | published | changes_requested  ("published" == CLAUDE.md "live")
  status: text("status").notNull().default("draft"),
  reviewNote: text("review_note"),
  creatorName: text("creator_name").notNull().default(""),
  // Legacy (pre phone sign-in). Nullable and never returned by the API.
  creatorEmail: text("creator_email"),

  // Funeral mode
  janazahAt: timestamp("janazah_at", { withTimezone: true }),
  janazahTimezone: text("janazah_timezone"), // IANA, e.g. "America/Chicago"
  janazahLocationName: text("janazah_location_name"),
  janazahMapUrl: text("janazah_map_url"),
  extraJanazahNotes: text("extra_janazah_notes"),
  familyMessage: text("family_message"),
  expensesUrl: text("expenses_url"), // LaunchGood / charity link-out only
  expensesTarget: integer("expenses_target"), // self-reported / demo
  expensesRaised: integer("expenses_raised"), // self-reported / demo

  // Nearby (graveside). Opt-in, off by default.
  nearbyOptIn: boolean("nearby_opt_in").notNull().default(false),
  cemeteryId: integer("cemetery_id").references(() => cemeteriesTable.id, {
    onDelete: "set null",
  }),
  burialSection: text("burial_section"),
  burialRow: text("burial_row"),
  burialPlot: text("burial_plot"),

  // Funeral pages stay out of search engines by default.
  hiddenFromSearch: boolean("hidden_from_search").notNull().default(true),
  updatedBy: text("updated_by"),
  duaCount: integer("dua_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
});

export const duaLogsTable = pgTable(
  "dua_logs",
  {
    id: serial("id").primaryKey(),
    memorialId: integer("memorial_id")
      .notNull()
      .references(() => memorialsTable.id, { onDelete: "cascade" }),
    deviceId: text("device_id").notNull(),
    duaDate: text("dua_date").notNull(),
    // "page" (made on the memorial page) or "nearby" (made at the cemetery)
    source: text("source").notNull().default("page"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("dua_logs_memorial_device_date_idx").on(
      table.memorialId,
      table.deviceId,
      table.duaDate,
    ),
  ],
);

export const insertMemorialSchema = createInsertSchema(memorialsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertMemorial = z.infer<typeof insertMemorialSchema>;
export type MemorialRow = typeof memorialsTable.$inferSelect;
export type DuaLogRow = typeof duaLogsTable.$inferSelect;
