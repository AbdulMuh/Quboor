import type { NotificationItem } from "@workspace/api-client-react";
import { fmt, his } from "@/lib/quboor";

/** How often the family's phone checks for new duas while the app is open. */
export const NOTIFICATION_POLL_MS = 4000;

function isToday(date: Date): boolean {
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export function timeAgo(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24 && isToday(date)) return `${hours} h ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Calm, plain wording. No counts-as-scores, no exclamation marks. */
export function describeNotification(n: NotificationItem): { title: string; detail: string } {
  const name = n.memorialName || "your loved one";
  if (n.type === "dua_summary") {
    const people = n.count === 1 ? "1 person" : `${fmt(n.count)} people`;
    const when = isToday(new Date(n.at)) ? "today" : `on ${new Date(n.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
    return { title: `${people} made dua for ${name} ${when}`, detail: `Latest ${timeAgo(n.at)}` };
  }
  const where = n.source === "nearby" ? `At ${his(n.memorialPronoun)} graveside` : `On ${his(n.memorialPronoun)} page`;
  return { title: `Someone made dua for ${name}`, detail: `${where} · ${timeAgo(n.at)}` };
}

/** Identity of a notification's latest activity: a summary changes when its count grows. */
export function activityKey(n: NotificationItem): string {
  return `${n.id}:${n.count}`;
}
