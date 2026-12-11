import type { NextFunction, Request, Response } from "express";

/**
 * Small in-memory sliding-window limiter. Fine for a single-instance hackathon
 * deploy; swap for a shared store (Redis) if we ever scale out.
 */
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly windowMs: number,
    private readonly max: number,
  ) {
    const timer = setInterval(() => this.prune(), Math.max(windowMs, 60_000)) as unknown as {
      unref?: () => void;
    };
    timer.unref?.();
  }

  /** Returns true when the action is allowed (and records it). */
  take(key: string): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  private prune() {
    const now = Date.now();
    for (const [k, v] of this.hits) {
      const recent = v.filter((t) => now - t < this.windowMs);
      if (recent.length === 0) this.hits.delete(k);
      else this.hits.set(k, recent);
    }
  }
}

export function clientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

export function rateLimitByIp(opts: { windowMs: number; max: number; message?: string }) {
  const limiter = new SlidingWindowLimiter(opts.windowMs, opts.max);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!limiter.take(clientIp(req))) {
      res.status(429).json({
        error: opts.message ?? "Too many requests. Please wait a moment and try again.",
      });
      return;
    }
    next();
  };
}
