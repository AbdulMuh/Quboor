import { Router, type IRouter } from "express";
import { desc, eq, ne } from "drizzle-orm";
import { db, memorialsTable } from "@workspace/db";
import {
  ListModerationQueueQueryParams,
  ListModerationQueueResponse,
  ReviewMemorialBody,
  ReviewMemorialParams,
  ReviewMemorialResponse,
} from "@workspace/api-zod";
import { formatMemorial, getWeeklyDuaCounts } from "../lib/memorialMapper";
import { readReviewerSession } from "../lib/session";

const router: IRouter = Router();

router.get("/moderation/memorials", async (req, res): Promise<void> => {
  const reviewer = readReviewerSession(req);
  if (!reviewer.authenticated) {
    res.status(401).json({ error: "Please sign in with a reviewer account." });
    return;
  }

  const query = ListModerationQueueQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const statusFilter = query.data.status ?? "pending";
  const rows =
    statusFilter === "all"
      ? await db
          .select()
          .from(memorialsTable)
          .where(ne(memorialsTable.status, "draft"))
          .orderBy(desc(memorialsTable.updatedAt))
      : await db
          .select()
          .from(memorialsTable)
          .where(eq(memorialsTable.status, statusFilter))
          .orderBy(desc(memorialsTable.updatedAt));

  const weeklyMap = await getWeeklyDuaCounts(rows.map((r) => r.id));
  const payload = rows.map((r) =>
    formatMemorial(r, weeklyMap.get(r.id) ?? 0, { includePrivate: true }),
  );

  res.json(ListModerationQueueResponse.parse(payload));
});

router.post("/moderation/memorials/:id/review", async (req, res): Promise<void> => {
  const reviewer = readReviewerSession(req);
  if (!reviewer.authenticated) {
    res.status(401).json({ error: "Please sign in with a reviewer account." });
    return;
  }

  const params = ReviewMemorialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = ReviewMemorialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  if (!existing) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const { decision, reviewNote } = parsed.data;
  if (decision === "request_changes" && (!reviewNote || reviewNote.trim().length < 3)) {
    res.status(400).json({
      error: "Please include a short note explaining what needs to be changed.",
    });
    return;
  }

  const [updated] = await db
    .update(memorialsTable)
    .set(
      decision === "approve"
        ? {
            status: "published",
            reviewNote: null,
            publishedAt: existing.publishedAt ?? new Date(),
            updatedAt: new Date(),
          }
        : {
            status: "changes_requested",
            reviewNote: reviewNote?.trim() ?? null,
            updatedAt: new Date(),
          },
    )
    .where(eq(memorialsTable.id, params.data.id))
    .returning();

  const weeklyMap = await getWeeklyDuaCounts([updated.id]);
  res.json(
    ReviewMemorialResponse.parse(
      formatMemorial(updated, weeklyMap.get(updated.id) ?? 0, { includePrivate: true }),
    ),
  );
});

export default router;
