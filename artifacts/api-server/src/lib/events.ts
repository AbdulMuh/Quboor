import { createHash } from "node:crypto";
import { db, eventsTable } from "@workspace/db";
import { logger } from "./logger";

export type EventName =
  | "page_started"
  | "page_created"
  | "share_tapped"
  | "page_viewed"
  | "mode_switched"
  | "dua_started"
  | "dua_completed"
  | "nearby_opened"
  | "cause_clicked"
  | "expenses_clicked"
  | "invite_sent"
  | "invite_accepted"
  | "notification_read";

/** Anonymous salted hash. The raw device id is never written to the events table. */
export function hashDevice(deviceId?: string | null): string | null {
  if (!deviceId) return null;
  const salt = process.env.EVENT_HASH_SALT ?? "quboor";
  return createHash("sha256").update(`${salt}:${deviceId}`).digest("hex").slice(0, 32);
}

/** Fire-and-forget: metrics must never break or slow a user action. */
export function logEvent(
  name: EventName,
  opts: { memorialId?: number | null; deviceId?: string | null; source?: string | null } = {},
): void {
  db.insert(eventsTable)
    .values({
      name,
      memorialId: opts.memorialId ?? null,
      deviceHash: hashDevice(opts.deviceId),
      source: opts.source ?? null,
    })
    .catch((err) => logger.warn({ err, name }, "Failed to log event"));
}
