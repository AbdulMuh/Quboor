import { pgTable, serial, text, real, boolean } from "drizzle-orm/pg-core";

export const cemeteriesTable = pgTable("cemeteries", {
  id: serial("id").primaryKey(),
  // Google Places place ID (type: cemetery). Null for seeded demo cemeteries.
  googlePlaceId: text("google_place_id").unique(),
  name: text("name").notNull(),
  address: text("address"),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  // Seeded rows are labelled as demo data wherever they are shown.
  isDemoData: boolean("is_demo_data").notNull().default(false),
});

export type CemeteryRow = typeof cemeteriesTable.$inferSelect;
