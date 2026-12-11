import { Router, type IRouter } from "express";
import { TrackEventBody } from "@workspace/api-zod";
import { logEvent } from "../lib/events";
import { rateLimitByIp } from "../lib/rateLimit";

const router: IRouter = Router();

// Client-side events only (allow-listed in the OpenAPI spec). Server-side events
// (page_created, dua_completed, mode_switched, ...) are logged by the routes themselves.
router.post("/events", rateLimitByIp({ windowMs: 60_000, max: 120 }), (req, res): void => {
  const parsed = TrackEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Unknown event." });
    return;
  }
  const { name, memorialId, deviceId, source } = parsed.data;
  logEvent(name, {
    memorialId: memorialId ?? null,
    deviceId: deviceId ? deviceId.slice(0, 100) : null,
    source: source ? source.slice(0, 40) : null,
  });
  res.sendStatus(204);
});

export default router;
