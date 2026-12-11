import { Router, type IRouter } from "express";
import { and, desc, eq, gte, ilike, ne, or, sql } from "drizzle-orm";
import { db, duaLogsTable, memorialManagersTable, memorialsTable } from "@workspace/db";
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
  GetRandomMemorialQueryParams,
  GetRandomMemorialResponse,
  ListCreatorMemorialsResponse,
  ListPublishedMemorialsQueryParams,
  ListPublishedMemorialsResponse,
  MakeDuaBody,
  MakeDuaParams,
  MakeDuaResponse,
  SubmitMemorialForReviewParams,
  SwitchMemorialModeBody,
  SwitchMemorialModeParams,
  SwitchMemorialModeResponse,
  SubmitMemorialForReviewResponse,
  UpdateMemorialBody,
  UpdateMemorialParams,
  UpdateMemorialResponse,
} from "@workspace/api-zod";
import { addDraftId, readCreatorSession } from "../lib/session";
import {
  autoApproveEnabled,
  canEdit,
  canSeePrivate,
  getAccess,
  getManagedMemorials,
} from "../lib/access";
import { logEvent } from "../lib/events";
import { SlidingWindowLimiter, clientIp, rateLimitByIp } from "../lib/rateLimit";
import {
  extractYear,
  formatMemorial,
  getUtcDateString,
  getWeeklyDuaCounts,
  makeSlug,
} from "../lib/memorialMapper";

const router: IRouter = Router();

// Anonymous draft creation is allowed (sign-in comes last, at Share), so cap it.
const createLimit = rateLimitByIp({
  windowMs: 60 * 60_000,
  max: 30,
  message: "That's a lot of new pages from one place. Please try again later.",
});
const duaByIp = new SlidingWindowLimiter(60_000, 60);
const duaByDevice = new SlidingWindowLimiter(60_000, 12);

const FIELD_KEYS = [
  "fullName", "pronoun", "birthDate", "passingDate", "relationship", "tribute",
  "photoUrl", "photoCropX", "photoCropY", "photoZoom", "causes",
  "janazahAt", "janazahTimezone", "janazahLocationName", "janazahMapUrl",
  "extraJanazahNotes", "familyMessage", "expensesUrl", "expensesTarget",
  "expensesRaised", "nearbyOptIn", "cemeteryId", "burialSection", "burialRow", "burialPlot",
] as const;

type MemorialValues = Partial<typeof memorialsTable.$inferInsert>;

/** Only the fields the client actually sent (undefined = leave unchanged). */
function collectFields(data: object): MemorialValues {
  const src = data as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of FIELD_KEYS) if (src[k] !== undefined) out[k] = src[k];
  if (typeof out.fullName === "string") out.fullName = out.fullName.trim();
  return out as MemorialValues;
}

function isHttpUrl(v: unknown): boolean {
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Every link on a public page must be http(s). Blocks javascript: and data: URLs. */
function invalidUrlMessage(fields: MemorialValues): string | null {
  const single: [string, unknown][] = [
    ["map link", fields.janazahMapUrl],
    ["expenses link", fields.expensesUrl],
  ];
  for (const [label, v] of single) {
    if (v !== undefined && v !== null && v !== "" && !isHttpUrl(v)) {
      return `The ${label} must start with http:// or https://.`;
    }
  }
  for (const c of fields.causes ?? []) {
    if (!isHttpUrl(c.url)) return `The link for "${c.name}" must start with http:// or https://.`;
  }
  return null;
}

// GET /memorials - List published memorials with optional search
router.get("/memorials", async (req, res): Promise<void> => {
  const query = ListPublishedMemorialsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const search = query.data.search?.trim();
  // Funeral pages are hidden from browse and search by default.
  const visible = and(
    eq(memorialsTable.status, "published"),
    eq(memorialsTable.hiddenFromSearch, false),
  );
  const whereClause = search
    ? and(
        visible,
        or(
          ilike(memorialsTable.fullName, `%${search}%`),
          ilike(memorialsTable.tribute, `%${search}%`),
        ),
      )
    : visible;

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

// GET /memorials/random - Random published memorial
router.get("/memorials/random", async (req, res): Promise<void> => {
  const query = GetRandomMemorialQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const excludeId = query.data.excludeId;
  const conditions = [
    eq(memorialsTable.status, "published"),
    eq(memorialsTable.hiddenFromSearch, false),
  ];
  if (excludeId !== undefined) {
    conditions.push(ne(memorialsTable.id, excludeId));
  }

  let [row] = await db
    .select()
    .from(memorialsTable)
    .where(and(...conditions))
    .orderBy(sql`power(random(), 1 + ln(1 + ${memorialsTable.duaCount})) desc`)
    .limit(1);

  if (!row && excludeId !== undefined) {
    [row] = await db
      .select()
      .from(memorialsTable)
      .where(and(eq(memorialsTable.status, "published"), eq(memorialsTable.hiddenFromSearch, false)))
      .orderBy(sql`power(random(), 1 + ln(1 + ${memorialsTable.duaCount})) desc`)
      .limit(1);
  }

  if (!row) {
    res.status(404).json({ error: "No published memorials available yet." });
    return;
  }

  const weeklyMap = await getWeeklyDuaCounts([row.id]);
  res.json(
    GetRandomMemorialResponse.parse(
      formatMemorial(row, weeklyMap.get(row.id) ?? 0),
    ),
  );
});

// GET /memorials/:id - Get single memorial.
// Unpublished pages are only visible to their managers (and reviewers).
router.get("/memorials/:id", async (req, res): Promise<void> => {
  const params = GetMemorialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db.select().from(memorialsTable).where(eq(memorialsTable.id, params.data.id));
  if (!row) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const access = await getAccess(req, row.id);
  const privileged = canSeePrivate(access);
  if (row.status !== "published" && !privileged) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const weeklyMap = await getWeeklyDuaCounts([row.id]);
  res.json(
    GetMemorialResponse.parse(
      formatMemorial(row, weeklyMap.get(row.id) ?? 0, { includePrivate: privileged }),
    ),
  );
});

// POST /memorials - Create a new draft.
// No sign-in needed: anonymous drafts are tied to this device by a signed cookie and
// are claimed by the creator's account when they verify their phone (at Share).
router.post("/memorials", createLimit, async (req, res): Promise<void> => {
  const parsed = CreateMemorialDraftBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const fields = collectFields(data);
  const urlError = invalidUrlMessage(fields);
  if (urlError) {
    res.status(400).json({ error: urlError });
    return;
  }

  const session = readCreatorSession(req);
  const fullName = (data.fullName ?? "").trim();

  const [created] = await db
    .insert(memorialsTable)
    .values({
      ...fields,
      slug: makeSlug(fullName || "draft"),
      fullName,
      pronoun: data.pronoun ?? "male",
      birthYear: data.birthYear ?? extractYear(data.birthDate),
      passingYear: data.passingYear ?? extractYear(data.passingDate),
      photoCropX: data.photoCropX ?? 50,
      photoCropY: data.photoCropY ?? 50,
      photoZoom: data.photoZoom ?? 1,
      causes: data.causes ?? [],
      mode: data.mode ?? "memorial",
      status: "draft",
      reviewNote: null,
      creatorName: session.name ?? "",
      hiddenFromSearch: (data.mode ?? "memorial") === "funeral",
      updatedBy: session.name ?? null,
      duaCount: 0,
    })
    .returning();

  if (session.userId !== null) {
    await db
      .insert(memorialManagersTable)
      .values({ memorialId: created.id, userId: session.userId, role: "owner" });
  } else {
    addDraftId(req, res, created.id);
  }

  logEvent("page_started", { memorialId: created.id });
  res
    .status(201)
    .json(CreateMemorialDraftResponse.parse(formatMemorial(created, 0, { includePrivate: true })));
});

// PATCH /memorials/:id - Auto-save a draft, or edit a page. Managers only.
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

  const access = await getAccess(req, existing.id);
  if (!canEdit(access)) {
    res.status(access.userId === null ? 401 : 403).json({
      error: "You don't have permission to edit this page.",
    });
    return;
  }

  const data = parsed.data;
  const fields = collectFields(data);
  const urlError = invalidUrlMessage(fields);
  if (urlError) {
    res.status(400).json({ error: urlError });
    return;
  }

  const nextBirthDate = data.birthDate !== undefined ? data.birthDate : existing.birthDate;
  const nextPassingDate = data.passingDate !== undefined ? data.passingDate : existing.passingDate;
  const birthYear =
    data.birthYear !== undefined
      ? data.birthYear
      : data.birthDate !== undefined
        ? extractYear(nextBirthDate)
        : existing.birthYear;
  const passingYear =
    data.passingYear !== undefined
      ? data.passingYear
      : data.passingDate !== undefined
        ? extractYear(nextPassingDate)
        : existing.passingYear;

  // A live page goes back to review only when its photo or any link changes.
  const sensitiveChange =
    (fields.photoUrl !== undefined && fields.photoUrl !== existing.photoUrl) ||
    (fields.expensesUrl !== undefined && fields.expensesUrl !== existing.expensesUrl) ||
    (fields.janazahMapUrl !== undefined && fields.janazahMapUrl !== existing.janazahMapUrl) ||
    (fields.causes !== undefined &&
      JSON.stringify(fields.causes) !== JSON.stringify(existing.causes));
  const backToReview = existing.status === "published" && sensitiveChange && !autoApproveEnabled();

  const session = readCreatorSession(req);
  const [updated] = await db
    .update(memorialsTable)
    .set({
      ...fields,
      birthYear,
      passingYear,
      ...(backToReview ? { status: "pending" } : {}),
      updatedBy: session.name ?? existing.updatedBy,
      updatedAt: new Date(),
    })
    .where(eq(memorialsTable.id, existing.id))
    .returning();

  const weeklyMap = await getWeeklyDuaCounts([updated.id]);
  res.json(
    UpdateMemorialResponse.parse(
      formatMemorial(updated, weeklyMap.get(updated.id) ?? 0, { includePrivate: true }),
    ),
  );
});

// DELETE /memorials/:id - Owner only (or the device that started an unclaimed draft).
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
  if (!existing) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const access = await getAccess(req, existing.id);
  const allowed =
    access.role === "owner" || (access.isDraftClaimant && existing.status === "draft");
  if (!allowed) {
    res.status(access.userId === null ? 401 : 403).json({
      error: "Only the owner of this page can delete it.",
    });
    return;
  }

  await db.delete(memorialsTable).where(eq(memorialsTable.id, existing.id));
  res.sendStatus(204);
});

// POST /memorials/:id/submit - Share: send for review (or publish when AUTO_APPROVE=true).
// Needs a signed-in manager, so this is where the phone sign-in happens.
router.post("/memorials/:id/submit", async (req, res): Promise<void> => {
  const params = SubmitMemorialForReviewParams.safeParse(req.params);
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

  const access = await getAccess(req, existing.id);
  if (access.role === null) {
    if (access.userId === null) {
      res.status(401).json({ error: "Please verify your phone number to share this page." });
    } else {
      res.status(403).json({ error: "You don't have permission to submit this page." });
    }
    return;
  }

  if (!existing.fullName || existing.fullName.trim().length < 2) {
    res.status(400).json({
      error: "Please enter the full name of your loved one before submitting.",
    });
    return;
  }

  const autoApprove = autoApproveEnabled();
  const session = readCreatorSession(req);
  const [updated] = await db
    .update(memorialsTable)
    .set({
      status: autoApprove ? "published" : "pending",
      publishedAt: autoApprove ? (existing.publishedAt ?? new Date()) : existing.publishedAt,
      reviewNote: null,
      updatedBy: session.name ?? existing.updatedBy,
      updatedAt: new Date(),
    })
    .where(eq(memorialsTable.id, params.data.id))
    .returning();

  logEvent("share_tapped", { memorialId: updated.id });
  if (existing.status === "draft") {
    logEvent("page_created", {
      memorialId: updated.id,
      source: autoApprove ? "auto_approve" : "review",
    });
  }

  const weeklyMap = await getWeeklyDuaCounts([updated.id]);
  res.json(
    SubmitMemorialForReviewResponse.parse(
      formatMemorial(updated, weeklyMap.get(updated.id) ?? 0, { includePrivate: true }),
    ),
  );
});

// POST /memorials/:id/switch-mode - Funeral <-> memorial. Owner only. The link never changes.
router.post("/memorials/:id/switch-mode", async (req, res): Promise<void> => {
  const params = SwitchMemorialModeParams.safeParse(req.params);
  const body = SwitchMemorialModeBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Please choose funeral or memorial." });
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

  const access = await getAccess(req, existing.id);
  if (access.userId === null) {
    res.status(401).json({ error: "Please sign in." });
    return;
  }
  if (access.role !== "owner") {
    res.status(403).json({ error: "Only the owner of this page can switch modes." });
    return;
  }

  let row = existing;
  if (existing.mode !== body.data.mode) {
    const session = readCreatorSession(req);
    [row] = await db
      .update(memorialsTable)
      .set({
        mode: body.data.mode,
        // Memorial pages become discoverable (browse/search); funeral pages stay private.
        hiddenFromSearch: body.data.mode === "funeral",
        updatedBy: session.name ?? existing.updatedBy,
        updatedAt: new Date(),
      })
      .where(eq(memorialsTable.id, existing.id))
      .returning();
    logEvent("mode_switched", {
      memorialId: row.id,
      source: `${existing.mode}_to_${body.data.mode}`,
    });
  }

  const weeklyMap = await getWeeklyDuaCounts([row.id]);
  res.json(
    SwitchMemorialModeResponse.parse(
      formatMemorial(row, weeklyMap.get(row.id) ?? 0, { includePrivate: true }),
    ),
  );
});

// POST /memorials/:id/dua - Record a dua (one per device, per page, per day).
router.post("/memorials/:id/dua", async (req, res): Promise<void> => {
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

  const deviceId = body.data.deviceId.slice(0, 100);
  if (!duaByIp.take(clientIp(req)) || !duaByDevice.take(deviceId)) {
    res.status(429).json({ error: "Please slow down a little. Ameen." });
    return;
  }

  const [memorial] = await db
    .select()
    .from(memorialsTable)
    .where(eq(memorialsTable.id, params.data.id));

  // Duas can only be made for live pages.
  if (!memorial || memorial.status !== "published") {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const source = body.data.source ?? "page";
  const today = getUtcDateString();
  const inserted = await db
    .insert(duaLogsTable)
    .values({ memorialId: memorial.id, deviceId, duaDate: today, source })
    .onConflictDoNothing()
    .returning();

  if (inserted.length === 0) {
    res.json(
      MakeDuaResponse.parse({
        memorialId: memorial.id,
        duaCount: memorial.duaCount,
        counted: false,
        message: "Ameen. Your dua for today has already been counted, and may it be accepted.",
      }),
    );
    return;
  }

  const [updated] = await db
    .update(memorialsTable)
    .set({ duaCount: sql`${memorialsTable.duaCount} + 1` })
    .where(eq(memorialsTable.id, memorial.id))
    .returning();

  logEvent("dua_completed", { memorialId: memorial.id, deviceId, source });

  res.json(
    MakeDuaResponse.parse({
      memorialId: updated.id,
      duaCount: updated.duaCount,
      counted: true,
      message:
        "Ameen. Your dua has been counted and shared with their family in their weekly summary.",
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
  if (session.userId === null) {
    res.json(ListCreatorMemorialsResponse.parse([]));
    return;
  }

  const rows = await getManagedMemorials(session.userId);

  const weeklyMap = await getWeeklyDuaCounts(rows.map((r) => r.id));
  const payload = rows.map((r) =>
    formatMemorial(r, weeklyMap.get(r.id) ?? 0, { includePrivate: true }),
  );

  res.json(ListCreatorMemorialsResponse.parse(payload));
});

// GET /creator/summary - Creator dashboard summary & weekly dua digest
router.get("/creator/summary", async (req, res): Promise<void> => {
  const session = readCreatorSession(req);
  if (session.userId === null) {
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

  const rows = await getManagedMemorials(session.userId);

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
