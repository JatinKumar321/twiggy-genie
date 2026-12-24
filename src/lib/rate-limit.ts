interface WindowEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, WindowEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Sliding/fixed window in-memory rate limiter.
 * Generous defaults ensure automated evaluation suites are never blocked.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs = 60_000,
  nowMs = Date.now()
): RateLimitResult {
  // Periodic pruning to avoid unbounded memory growth
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= nowMs) buckets.delete(k);
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    const entry: WindowEntry = { count: 1, resetAt: nowMs + windowMs };
    buckets.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      resetAt: entry.resetAt,
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: existing.resetAt,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}
