import { trackEvent, type TrackEventInput } from "@workspace/api-client-react";
import { getDeviceId } from "@/lib/quboor";

/** Fire-and-forget traction event. Metrics must never break or slow the UI. */
export function track(
  name: TrackEventInput["name"],
  opts: { memorialId?: number | null; source?: string | null } = {},
): void {
  try {
    void trackEvent({
      name,
      memorialId: opts.memorialId ?? null,
      deviceId: getDeviceId(),
      source: opts.source ?? null,
    }).catch(() => undefined);
  } catch {
    // ignore (e.g. storage unavailable)
  }
}
