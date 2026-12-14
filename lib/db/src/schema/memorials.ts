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
import { createInsertSchema } from "drizzle-zod";
import { cemeteriesTable } from "./cemeteries";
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
  mode: text("mode").notNull().default("memorial"),
  birthYear: integer("birth_year"),
  passingYear: integer("passing_year"),
  birthDate: text("birth_date"),
  passingDate: text("passing_date"),
  janazahAt: text("janazah_at"),
  janazahLocationName: text("janazah_location_name"),
  janazahMapUrl: text("janazah_map_url"),
  extraJanazahNotes: text("extra_janazah_notes"),
  relationship: text("relationship"),
  tribute: text("tribute"),
  photoUrl: text("photo_url"),
  photoCropX: real("photo_crop_x").notNull().default(50),
  photoCropY: real("photo_crop_y").notNull().default(50),
  photoZoom: real("photo_zoom").notNull().default(1),
  causes: jsonb("causes").$type<MemorialCauseRecord[]>().notNull().default([]),
  // Optional fundraiser for the funeral/burial costs (link-out only; shown in both modes).
  burialFundName: text("burial_fund_name"),
  burialFundUrl: text("burial_fund_url"),
  status: text("status").notNull().default("draft"),
  reviewNote: text("review_note"),
  creatorName: text("creator_name").notNull(),
  creatorEmail: text("creator_email").notNull(),
  duaCount: integer("dua_count").notNull().default(0),

  // Nearby (graveside). Opt-in, off by default. Burial place is public only when opted in.
  nearbyOptIn: boolean("nearby_opt_in").notNull().default(false),
  cemeteryId: integer("cemetery_id").references(() => cemeteriesTable.id, {
    onDelete: "set null",
  }),
  burialSection: text("burial_section"),
  burialRow: text("burial_row"),
  burialPlot: text("burial_plot"),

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
