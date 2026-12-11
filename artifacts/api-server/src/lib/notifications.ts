import { sql } from "drizzle-orm";
import { db, notificationsTable } from "@workspace/db";

export type DuaSource = "page" | "nearby";

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Called after a dua is counted. Every owner of the page sees it in their feed.
 *
 * - Live (one row per dua): duas made at the graveside, and every dua while the
 *   page is in Funeral mode (the family wants to see them as they happen).
 * - Summary (one row per page per UTC day, count incremented): page duas in
 *   Memorial mode. Each increment marks the row unread again.
 *
 * Volume is bounded by the dua rules: one per device per page per day, rate limited.
 */
export async function recordDuaNotification(opts: {
  memorialId: number;
  mode: string;
  source: DuaSource;
}): Promise<void> {
  const now = new Date();
  const live = opts.source === "nearby" || opts.mode === "funeral";

  if (live) {
    await db.insert(notificationsTable).values({
      memorialId: opts.memorialId,
      type: "dua_live",
      count: 1,
      source: opts.source,
      periodStart: now,
      periodEnd: now,
    });
    return;
  }

  await db
    .insert(notificationsTable)
    .values({
      memorialId: opts.memorialId,
      type: "dua_summary",
      count: 1,
      source: opts.source,
      periodStart: startOfUtcDay(now),
      periodEnd: now,
    })
    .onConflictDoUpdate({
      target: [notificationsTable.memorialId, notificationsTable.periodStart],
      targetWhere: sql`type = 'dua_summary'`,
      set: {
        count: sql`${notificationsTable.count} + 1`,
        source: opts.source,
        periodEnd: now,
        readAt: null,
      },
    });
}
