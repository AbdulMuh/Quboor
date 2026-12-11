import type { Request } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, memorialManagersTable, memorialsTable, type MemorialRow } from "@workspace/db";
import { readCreatorSession, readDraftIds, readReviewerSession } from "./session";

export interface Access {
  userId: number | null;
  role: "owner" | "manager" | null;
  /** Started this draft on this device and nobody has claimed it yet. */
  isDraftClaimant: boolean;
  isReviewer: boolean;
}

export async function getAccess(req: Request, memorialId: number): Promise<Access> {
  const session = readCreatorSession(req);
  const isReviewer = readReviewerSession(req).authenticated;

  let role: Access["role"] = null;
  if (session.userId !== null) {
    const [row] = await db
      .select({ role: memorialManagersTable.role })
      .from(memorialManagersTable)
      .where(
        and(
          eq(memorialManagersTable.memorialId, memorialId),
          eq(memorialManagersTable.userId, session.userId),
        ),
      );
    role = row?.role === "owner" ? "owner" : row ? "manager" : null;
  }

  let isDraftClaimant = false;
  if (readDraftIds(req).includes(memorialId)) {
    const [anyManager] = await db
      .select({ userId: memorialManagersTable.userId })
      .from(memorialManagersTable)
      .where(eq(memorialManagersTable.memorialId, memorialId))
      .limit(1);
    isDraftClaimant = !anyManager;
  }

  return { userId: session.userId, role, isDraftClaimant, isReviewer };
}

/** May change this page's content. */
export const canEdit = (a: Access): boolean => a.role !== null || a.isDraftClaimant;

/** May see the page while it is unpublished, and see private fields. */
export const canSeePrivate = (a: Access): boolean => canEdit(a) || a.isReviewer;

/** Pages the signed-in user owns or manages. */
export async function getManagedMemorials(userId: number): Promise<MemorialRow[]> {
  const rows = await db
    .select({ memorial: memorialsTable })
    .from(memorialsTable)
    .innerJoin(memorialManagersTable, eq(memorialManagersTable.memorialId, memorialsTable.id))
    .where(eq(memorialManagersTable.userId, userId))
    .orderBy(desc(memorialsTable.updatedAt));
  return rows.map((r) => r.memorial);
}

export const autoApproveEnabled = (): boolean =>
  (process.env.AUTO_APPROVE ?? "").trim().toLowerCase() === "true";
