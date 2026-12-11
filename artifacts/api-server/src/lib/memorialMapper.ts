import { sql, inArray, gte, and } from "drizzle-orm";
import { db, duaLogsTable, type MemorialRow } from "@workspace/db";

export function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "memorial"}-${suffix}`;
}

export function extractYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})/);
  if (!match) return null;
  const yr = parseInt(match[1], 10);
  return Number.isNaN(yr) ? null : yr;
}

export function getUtcDateString(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export async function getWeeklyDuaCounts(
  memorialIds: number[],
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (memorialIds.length === 0) return result;

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      memorialId: duaLogsTable.memorialId,
      count: sql<number>`count(*)::int`,
    })
    .from(duaLogsTable)
    .where(
      and(
        inArray(duaLogsTable.memorialId, memorialIds),
        gte(duaLogsTable.createdAt, sevenDaysAgo),
      ),
    )
    .groupBy(duaLogsTable.memorialId);

  for (const row of rows) {
    result.set(row.memorialId, row.count);
  }
  return result;
}

export interface FormatOptions {
  /** Managers and reviewers see everything, including burial details. */
  includePrivate?: boolean;
}

export function formatMemorial(
  row: MemorialRow,
  duasThisWeek: number,
  opts: FormatOptions = {},
) {
  // Privacy: burial place is only public if the family opted in to Nearby.
  const showBurial = Boolean(opts.includePrivate) || row.nearbyOptIn;
  return {
    id: row.id,
    slug: row.slug,
    fullName: row.fullName,
    pronoun: row.pronoun === "female" ? ("female" as const) : ("male" as const),
    birthYear: row.birthYear ?? null,
    passingYear: row.passingYear ?? null,
    birthDate: row.birthDate ?? null,
    passingDate: row.passingDate ?? null,
    relationship: row.relationship ?? null,
    tribute: row.tribute ?? null,
    photoUrl: row.photoUrl ?? null,
    photoCropX: row.photoCropX,
    photoCropY: row.photoCropY,
    photoZoom: row.photoZoom,
    causes: Array.isArray(row.causes) ? row.causes : [],
    status: row.status as "draft" | "pending" | "published" | "changes_requested",
    reviewNote: row.reviewNote ?? null,
    creatorName: row.creatorName,
    duaCount: row.duaCount,
    duasThisWeek,
    mode: row.mode === "funeral" ? ("funeral" as const) : ("memorial" as const),
    janazahAt: row.janazahAt ?? null,
    janazahTimezone: row.janazahTimezone ?? null,
    janazahLocationName: row.janazahLocationName ?? null,
    janazahMapUrl: row.janazahMapUrl ?? null,
    extraJanazahNotes: row.extraJanazahNotes ?? null,
    familyMessage: row.familyMessage ?? null,
    expensesUrl: row.expensesUrl ?? null,
    expensesTarget: row.expensesTarget ?? null,
    expensesRaised: row.expensesRaised ?? null,
    nearbyOptIn: row.nearbyOptIn,
    cemeteryId: showBurial ? (row.cemeteryId ?? null) : null,
    burialSection: showBurial ? (row.burialSection ?? null) : null,
    burialRow: showBurial ? (row.burialRow ?? null) : null,
    burialPlot: showBurial ? (row.burialPlot ?? null) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt ?? null,
  };
}
