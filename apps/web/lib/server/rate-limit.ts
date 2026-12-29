import { AppError } from "./errors";

/**
 * Counts per server process, which is right for one staging instance. Before
 * running several instances, move the counts to a shared store.
 */
const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, max: number, windowSecs: number, now = Date.now()): void {
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowSecs * 1000 });
    return;
  }
  if (++entry.count > max) throw new AppError(429, "Too many tries. Please wait a few minutes and try again.", "rate_limited");
}
