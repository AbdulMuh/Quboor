import { Router, type IRouter, type Request } from "express";
import { and, desc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { db, duaLogsTable, memorialsTable } from "@workspace/db";
import {
  CreateMemorialDraftBody,
  CreateMemorialDraftResponse,
  DeleteMemorialParams,
  GetCommunityStatsResponse,
  GetCreatorSummaryResponse,
  GetDuaStatusParams,
  GetDuaStatusResponse,
  GetMemorialParams,
  GetMemorialResponse,
  ListCreatorMemorialsResponse,
  ListPublishedMemorialsQueryParams,
  ListPublishedMemorialsResponse,
  MakeDuaBody,
  MakeDuaParams,
  MakeDuaResponse,
  PublishMemorialParams,
  PublishMemorialResponse,
  SwitchMemorialModeParams,
  SwitchMemorialModeResponse,
  UpdateMemorialBody,
  UpdateMemorialParams,
  UpdateMemorialResponse,
} from "@workspace/api-zod";
import { readCreatorSession } from "../lib/session";
import { logEvent } from "../lib/events";
import { recordDuaNotification } from "../lib/notifications";
import { rateLimitByIp } from "../lib/rateLimit";
import {
  extractYear,
  formatMemorial,
  getUtcDateString,
  getWeeklyDuaCounts,
  makeSlug,
} from "../lib/memorialMapper";

const router: IRouter = Router();
const duaLimit = rateLimitByIp({ windowMs: 60_000, max: 30 });

function isMemorialOwner(
  req: Request,
  creatorId: string,
): boolean {
  const session = readCreatorSession(req);
  return session.authenticated && session.ownerId === creatorId;
}

// GET /memorials - List published memorial-mode pages with optional search
router.get("/memorials", async (req, res): Promise<void> => {
  const query = ListPublishedMemorialsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const search = query.data.search?.trim();
  // Browse/search shows memorial-mode pages only. Funeral pages are reachable by
  // their shared link (GET /memorials/:id) but are not listed.
  const listable = and(
    eq(memorialsTable.status, "published"),
    eq(memorialsTable.mode, "memorial"),
  );
  const whereClause = search
    ? and(
        listable,
        or(
          ilike(memorialsTable.fullName, `%${search}%`),
          ilike(memorialsTable.tribute, `%${search}%`),
        ),
      )
    : listable;

  const rows = await db
    .select()
    .from(memorialsTable)
    .where(whereClause)
    .orderBy(desc(memorialsTable.publishedAt), desc(memorialsTable.id));

  const weeklyMap = await getWeeklyDuaCounts(rows.map((r) => r.id));
  const payload = rows.map((r) => formatMemorial(r, weeklyMap.get(r.id) ?? 0));

  res.json(ListPublishedMemorialsResponse.parse(payload));
});

// GET /memorials/stats - Community aggregate counts
router.get("/memorials/stats", async (_req, res): Promise<void> => {
  const [counts] = await db
    .select({
      publishedMemorials: sql<number>`count(*) filter (where ${memorialsTable.status} = 'published')::int`,
      totalDuasMade: sql<number>`coalesce(sum(${memorialsTable.duaCount}) filter (where ${memorialsTable.status} = 'published'), 0)::int`,
      pendingReviewCount: sql<number>`count(*) filter (where ${memorialsTable.status} = 'pending')::int`,
    })
    .from(memorialsTable);

  const today = getUtcDateString();
  const [todayCounts] = await db
    .select({
      duasToday: sql<number>`count(*)::int`,
    })
    .from(duaLogsTable)
    .where(eq(duaLogsTable.duaDate, today));

  res.json(
    GetCommunityStatsResponse.parse({
      publishedMemorials: counts?.publishedMemorials ?? 0,
      totalDuasMade: counts?.totalDuasMade ?? 0,
      duasToday: todayCounts?.duasToday ?? 0,
      pendingReviewCount: counts?.pendingReviewCount ?? 0,
    }),
  );
});

// GET /memorials/:id - Get single memorial
router.get("/memorials/:id", async (req, res): Promise<void> => {
  const params = GetMemorialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  if (!row) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  if (row.status !== "published" && !isMemorialOwner(req, row.creatorEmail)) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const weeklyMap = await getWeeklyDuaCounts([row.id]);
  res.json(
    GetMemorialResponse.parse(formatMemorial(row, weeklyMap.get(row.id) ?? 0)),
  );
});

// POST /memorials - Create a new draft
router.post("/memorials", async (req, res): Promise<void> => {
  const session = readCreatorSession(req);
  if (!session.authenticated || !session.name || !session.ownerId) {
    res.status(401).json({ error: "Please sign in to create a memorial." });
    return;
  }

  const parsed = CreateMemorialDraftBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const fullName = (data.fullName ?? "").trim();
  const birthYear = data.birthYear ?? extractYear(data.birthDate);
  const passingYear = data.passingYear ?? extractYear(data.passingDate);

  const [created] = await db
    .insert(memorialsTable)
    .values({
      slug: makeSlug(fullName || "draft"),
      fullName,
      pronoun: data.pronoun ?? "male",
      mode: "funeral",
      birthYear,
      passingYear,
      birthDate: data.birthDate ?? null,
      passingDate: data.passingDate ?? null,
      janazahAt: data.janazahAt ?? null,
      janazahLocationName: data.janazahLocationName?.trim() || null,
      janazahMapUrl: data.janazahMapUrl ?? null,
      extraJanazahNotes: data.extraJanazahNotes?.trim() || null,
      relationship: data.relationship ?? null,
      tribute: data.tribute ?? null,
      photoUrl: data.photoUrl ?? null,
      photoCropX: data.photoCropX ?? 50,
      photoCropY: data.photoCropY ?? 50,
      photoZoom: data.photoZoom ?? 1,
      causes: data.causes ?? [],
      burialFundName: data.burialFundName?.trim() || null,
      burialFundUrl: data.burialFundUrl?.trim() || null,
      status: "draft",
      reviewNote: null,
      creatorName: session.name,
      creatorEmail: session.ownerId,
      duaCount: 0,
    })
    .returning();

  logEvent("page_created", { memorialId: created.id });
  res.status(201).json(CreateMemorialDraftResponse.parse(formatMemorial(created, 0)));
});

// PATCH /memorials/:id - Auto-save draft or edit returned page
router.patch("/memorials/:id", async (req, res): Promise<void> => {
  const params = UpdateMemorialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateMemorialBody.safeParse(req.body);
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

  if (!isMemorialOwner(req, existing.creatorEmail)) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const data = parsed.data;
  const nextBirthDate =
    data.birthDate !== undefined ? data.birthDate : existing.birthDate;
  const nextPassingDate =
    data.passingDate !== undefined ? data.passingDate : existing.passingDate;
  const nextBirthYear =
    data.birthYear !== undefined
      ? data.birthYear
      : data.birthDate !== undefined
        ? extractYear(nextBirthDate)
        : existing.birthYear;
  const nextPassingYear =
    data.passingYear !== undefined
      ? data.passingYear
      : data.passingDate !== undefined
        ? extractYear(nextPassingDate)
        : existing.passingYear;
  const nextJanazahLocationName =
    data.janazahLocationName !== undefined
      ? data.janazahLocationName?.trim() || null
      : existing.janazahLocationName;
  const nextExtraJanazahNotes =
    data.extraJanazahNotes !== undefined
      ? data.extraJanazahNotes?.trim() || null
      : existing.extraJanazahNotes;

  const [updated] = await db
    .update(memorialsTable)
    .set({
      fullName: data.fullName !== undefined ? data.fullName : existing.fullName,
      pronoun: data.pronoun !== undefined ? data.pronoun : existing.pronoun,
      birthDate: nextBirthDate,
      passingDate: nextPassingDate,
      janazahAt:
        data.janazahAt !== undefined ? data.janazahAt : existing.janazahAt,
      janazahLocationName: nextJanazahLocationName,
      janazahMapUrl:
        data.janazahMapUrl !== undefined ? data.janazahMapUrl : existing.janazahMapUrl,
      extraJanazahNotes: nextExtraJanazahNotes,
      birthYear: nextBirthYear,
      passingYear: nextPassingYear,
      relationship:
        data.relationship !== undefined
          ? data.relationship
          : existing.relationship,
      tribute: data.tribute !== undefined ? data.tribute : existing.tribute,
      photoUrl: data.photoUrl !== undefined ? data.photoUrl : existing.photoUrl,
      photoCropX:
        data.photoCropX !== undefined ? data.photoCropX : existing.photoCropX,
      photoCropY:
        data.photoCropY !== undefined ? data.photoCropY : existing.photoCropY,
      photoZoom:
        data.photoZoom !== undefined ? data.photoZoom : existing.photoZoom,
      causes: data.causes !== undefined ? data.causes : existing.causes,
      burialFundName:
        data.burialFundName !== undefined
          ? data.burialFundName?.trim() || null
          : existing.burialFundName,
      burialFundUrl:
        data.burialFundUrl !== undefined
          ? data.burialFundUrl?.trim() || null
          : existing.burialFundUrl,
      updatedAt: new Date(),
    })
    .where(eq(memorialsTable.id, params.data.id))
    .returning();

  const weeklyMap = await getWeeklyDuaCounts([updated.id]);
  res.json(
    UpdateMemorialResponse.parse(
      formatMemorial(updated, weeklyMap.get(updated.id) ?? 0),
    ),
  );
});

// DELETE /memorials/:id - Delete a draft
router.delete("/memorials/:id", async (req, res): Promise<void> => {
  const params = DeleteMemorialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  if (
    !existing ||
    !isMemorialOwner(req, existing.creatorEmail) ||
    existing.status !== "draft"
  ) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  await db
    .delete(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  res.sendStatus(204);
});

// POST /memorials/:id/submit - Publish a creator's page immediately for the demo
router.post("/memorials/:id/submit", async (req, res): Promise<void> => {
  const params = PublishMemorialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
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

  if (!isMemorialOwner(req, existing.creatorEmail)) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  if (!existing.fullName || existing.fullName.trim().length < 2) {
    res.status(400).json({
      error: "Please enter the full name of your loved one before submitting.",
    });
    return;
  }
  // Janazah time is optional: families often publish before it is set.
  if (!existing.janazahLocationName?.trim()) {
    res.status(400).json({
      error: "Please add the janazah location before publishing.",
    });
    return;
  }

  const [updated] = await db
    .update(memorialsTable)
    .set({
      status: "published",
      reviewNote: null,
      publishedAt: existing.publishedAt ?? new Date(),
      updatedAt: new Date(),
    })
    .where(eq(memorialsTable.id, params.data.id))
    .returning();

  logEvent("share_tapped", { memorialId: updated.id });

  const weeklyMap = await getWeeklyDuaCounts([updated.id]);
  res.json(
    PublishMemorialResponse.parse(
      formatMemorial(updated, weeklyMap.get(updated.id) ?? 0),
    ),
  );
});

// POST /memorials/:id/switch-mode - Owner-controlled Funeral -> Memorial transition
router.post("/memorials/:id/switch-mode", async (req, res): Promise<void> => {
  const params = SwitchMemorialModeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  if (
    !existing ||
    existing.status !== "published" ||
    !isMemorialOwner(req, existing.creatorEmail)
  ) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  if (existing.mode === "memorial") {
    const weeklyMap = await getWeeklyDuaCounts([existing.id]);
    res.json(
      SwitchMemorialModeResponse.parse(
        formatMemorial(existing, weeklyMap.get(existing.id) ?? 0),
      ),
    );
    return;
  }

  const [updated] = await db
    .update(memorialsTable)
    .set({ mode: "memorial", updatedAt: new Date() })
    .where(eq(memorialsTable.id, existing.id))
    .returning();

  logEvent("mode_switched", { memorialId: updated.id, source: "memorial" });

  const weeklyMap = await getWeeklyDuaCounts([updated.id]);
  res.json(
    SwitchMemorialModeResponse.parse(
      formatMemorial(updated, weeklyMap.get(updated.id) ?? 0),
    ),
  );
});

// POST /memorials/:id/dua - Record a dua (honest 1 per device per page per day)
router.post("/memorials/:id/dua", duaLimit, async (req, res): Promise<void> => {
  const params = MakeDuaParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = MakeDuaBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [memorial] = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  if (!memorial) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  if (memorial.status !== "published") {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const today = getUtcDateString();
  const inserted = await db
    .insert(duaLogsTable)
    .values({
      memorialId: memorial.id,
      deviceId: body.data.deviceId,
      duaDate: today,
      source: body.data.source ?? "page",
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length === 0) {
    res.json(
      MakeDuaResponse.parse({
        memorialId: memorial.id,
        duaCount: memorial.duaCount,
        counted: false,
        message:
          "Ameen. Your dua for today has already been counted, and may it be accepted.",
      }),
    );
    return;
  }

  const [updated] = await db
    .update(memorialsTable)
    .set({
      duaCount: sql`${memorialsTable.duaCount} + 1`,
    })
    .where(eq(memorialsTable.id, memorial.id))
    .returning();

  logEvent("dua_completed", {
    memorialId: updated.id,
    deviceId: body.data.deviceId,
    source: body.data.source ?? "page",
  });

  // The family's phone polls for this. A failure here must never undo the dua.
  try {
    await recordDuaNotification({
      memorialId: updated.id,
      mode: updated.mode,
      source: body.data.source ?? "page",
    });
  } catch (err) {
    req.log.error({ err }, "Failed to record dua notification");
  }

  res.json(
    MakeDuaResponse.parse({
      memorialId: updated.id,
      duaCount: updated.duaCount,
      counted: true,
      message:
        "Ameen. Your dua has been counted, and their family will be told.",
    }),
  );
});

// GET /memorials/:id/dua-status/:deviceId
router.get(
  "/memorials/:id/dua-status/:deviceId",
  async (req, res): Promise<void> => {
    const params = GetDuaStatusParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [memorial] = await db
      .select()
      .from(memorialsTable)
      .where(eq(memorialsTable.id, params.data.id));

    if (!memorial) {
      res.status(404).json({ error: "Memorial not found." });
      return;
    }

    if (memorial.status !== "published") {
      res.status(404).json({ error: "Memorial not found." });
      return;
    }

    const today = getUtcDateString();
    const [existingLog] = await db
      .select()
      .from(duaLogsTable)
      .where(
        and(
          eq(duaLogsTable.memorialId, memorial.id),
          eq(duaLogsTable.deviceId, params.data.deviceId),
          eq(duaLogsTable.duaDate, today),
        ),
      )
      .limit(1);

    res.json(
      GetDuaStatusResponse.parse({
        prayedToday: Boolean(existingLog),
        duaCount: memorial.duaCount,
      }),
    );
  },
);

// GET /creator/memorials - All memorials belonging to the signed-in creator
router.get("/creator/memorials", async (req, res): Promise<void> => {
  const session = readCreatorSession(req);
  if (!session.authenticated || !session.ownerId) {
    res.json(ListCreatorMemorialsResponse.parse([]));
    return;
  }

  const rows = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.creatorEmail, session.ownerId))
    .orderBy(desc(memorialsTable.updatedAt));

  const weeklyMap = await getWeeklyDuaCounts(rows.map((r) => r.id));
  const payload = rows.map((r) => formatMemorial(r, weeklyMap.get(r.id) ?? 0));

  res.json(ListCreatorMemorialsResponse.parse(payload));
});

// GET /creator/summary - Creator dashboard summary & weekly dua digest
router.get("/creator/summary", async (req, res): Promise<void> => {
  const session = readCreatorSession(req);
  if (!session.authenticated || !session.ownerId) {
    res.json(
      GetCreatorSummaryResponse.parse({
        totalPages: 0,
        publishedCount: 0,
        pendingCount: 0,
        draftCount: 0,
        changesRequestedCount: 0,
        totalDuasAcrossPages: 0,
        duasThisWeekAcrossPages: 0,
        recentActivity: [],
      }),
    );
    return;
  }

  const rows = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.creatorEmail, session.ownerId))
    .orderBy(desc(memorialsTable.updatedAt));

  const ids = rows.map((r) => r.id);
  const weeklyMap = await getWeeklyDuaCounts(ids);

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const lastDuaRows =
    ids.length > 0
      ? await db
          .select({
            memorialId: duaLogsTable.memorialId,
            lastDuaAt: sql<Date | null>`max(${duaLogsTable.createdAt})`,
          })
          .from(duaLogsTable)
          .where(
            and(
              sql`${duaLogsTable.memorialId} = ANY(${sql.raw(`ARRAY[${ids.join(",")}]::int[]`)})`,
              gte(duaLogsTable.createdAt, sevenDaysAgo),
            ),
          )
          .groupBy(duaLogsTable.memorialId)
      : [];

  const lastDuaMap = new Map<number, Date | null>();
  for (const row of lastDuaRows) {
    lastDuaMap.set(row.memorialId, row.lastDuaAt ? new Date(row.lastDuaAt) : null);
  }

  let publishedCount = 0;
  let pendingCount = 0;
  let draftCount = 0;
  let changesRequestedCount = 0;
  let totalDuasAcrossPages = 0;
  let duasThisWeekAcrossPages = 0;

  for (const row of rows) {
    if (row.status === "published") publishedCount++;
    else if (row.status === "pending") pendingCount++;
    else if (row.status === "draft") draftCount++;
    else if (row.status === "changes_requested") changesRequestedCount++;

    totalDuasAcrossPages += row.duaCount;
    duasThisWeekAcrossPages += weeklyMap.get(row.id) ?? 0;
  }

  const recentActivity = rows
    .filter((r) => r.status === "published")
    .map((r) => ({
      memorialId: r.id,
      memorialName: r.fullName,
      countThisWeek: weeklyMap.get(r.id) ?? 0,
      totalCount: r.duaCount,
      lastDuaAt: lastDuaMap.get(r.id) ?? r.publishedAt ?? r.updatedAt,
    }));

  res.json(
    GetCreatorSummaryResponse.parse({
      totalPages: rows.length,
      publishedCount,
      pendingCount,
      draftCount,
      changesRequestedCount,
      totalDuasAcrossPages,
      duasThisWeekAcrossPages,
      recentActivity,
    }),
  );
});

export default router;
