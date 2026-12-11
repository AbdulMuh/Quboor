import { Router, type IRouter } from "express";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, memorialsTable, notificationsTable } from "@workspace/db";
import {
  ListNotificationsResponse,
  MarkNotificationsReadBody,
  MarkNotificationsReadResponse,
} from "@workspace/api-zod";
import { readCreatorSession } from "../lib/session";
import { logEvent } from "../lib/events";

const router: IRouter = Router();
const FEED_LIMIT = 20;

/** Notifications on pages owned by this owner id (the phone digest). */
function ownedBy(ownerId: string) {
  return inArray(
    notificationsTable.memorialId,
    db.select({ id: memorialsTable.id }).from(memorialsTable).where(eq(memorialsTable.creatorEmail, ownerId)),
  );
}

async function unreadCount(ownerId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notificationsTable)
    .where(and(ownedBy(ownerId), isNull(notificationsTable.readAt)));
  return row?.count ?? 0;
}

// GET /notifications - the owner's dua notifications, newest activity first.
// Polled every few seconds by the family's phone; signed-out callers get an empty feed.
router.get("/notifications", async (req, res): Promise<void> => {
  const session = readCreatorSession(req);
  if (!session.authenticated || !session.ownerId) {
    res.json(ListNotificationsResponse.parse({ unreadCount: 0, items: [] }));
    return;
  }

  const rows = await db
    .select({
      id: notificationsTable.id,
      memorialId: notificationsTable.memorialId,
      memorialName: memorialsTable.fullName,
      memorialPronoun: memorialsTable.pronoun,
      type: notificationsTable.type,
      count: notificationsTable.count,
      source: notificationsTable.source,
      at: notificationsTable.periodEnd,
      readAt: notificationsTable.readAt,
    })
    .from(notificationsTable)
    .innerJoin(memorialsTable, eq(memorialsTable.id, notificationsTable.memorialId))
    .where(eq(memorialsTable.creatorEmail, session.ownerId))
    .orderBy(desc(notificationsTable.periodEnd), desc(notificationsTable.id))
    .limit(FEED_LIMIT);

  res.set("Cache-Control", "no-store");
  res.json(
    ListNotificationsResponse.parse({
      unreadCount: await unreadCount(session.ownerId),
      items: rows.map((r) => ({
        id: r.id,
        memorialId: r.memorialId,
        memorialName: r.memorialName,
        memorialPronoun: r.memorialPronoun === "female" ? "female" : "male",
        type: r.type === "dua_summary" ? "dua_summary" : "dua_live",
        count: r.count,
        source: r.source ?? null,
        at: r.at,
        read: r.readAt !== null,
      })),
    }),
  );
});

// POST /notifications/read - mark all (or the given) unread notifications as read.
router.post("/notifications/read", async (req, res): Promise<void> => {
  const session = readCreatorSession(req);
  if (!session.authenticated || !session.ownerId) {
    res.status(401).json({ error: "Please sign in." });
    return;
  }

  const body = MarkNotificationsReadBody.safeParse(req.body ?? {});
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const ids = body.data.ids?.filter((id) => Number.isInteger(id)).slice(0, 100);

  const marked = await db
    .update(notificationsTable)
    .set({ readAt: new Date() })
    .where(
      and(
        ownedBy(session.ownerId),
        isNull(notificationsTable.readAt),
        ids && ids.length > 0 ? inArray(notificationsTable.id, ids) : undefined,
      ),
    )
    .returning({ id: notificationsTable.id, memorialId: notificationsTable.memorialId });

  for (const memorialId of new Set(marked.map((m) => m.memorialId))) {
    logEvent("notification_read", { memorialId });
  }

  res.json(MarkNotificationsReadResponse.parse({ unreadCount: await unreadCount(session.ownerId) }));
});

export default router;
