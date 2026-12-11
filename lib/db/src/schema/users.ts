import { pgTable, serial, text, integer, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { memorialsTable } from "./memorials";

// Creators and managers only. Visitors never have an account.
export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  // Normalised "+15551234567". Private: never returned by public endpoints.
  phone: text("phone").notNull().unique(),
  name: text("name").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memorialManagersTable = pgTable(
  "memorial_managers",
  {
    memorialId: integer("memorial_id")
      .notNull()
      .references(() => memorialsTable.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    // "owner" | "manager". Only the owner switches mode, deletes, removes managers.
    role: text("role").notNull().default("manager"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.memorialId, t.userId] })],
);

export const managerInvitesTable = pgTable("manager_invites", {
  id: serial("id").primaryKey(),
  memorialId: integer("memorial_id")
    .notNull()
    .references(() => memorialsTable.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  createdByUserId: integer("created_by_user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  acceptedByUserId: integer("accepted_by_user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
});

export type UserRow = typeof usersTable.$inferSelect;
export type MemorialManagerRow = typeof memorialManagersTable.$inferSelect;
