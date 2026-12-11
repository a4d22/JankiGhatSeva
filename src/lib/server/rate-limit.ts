// Basic in-memory sliding-window rate limiter.
// Per process only: fine for local dev and a single server. On multi-instance hosting each
// instance keeps its own counters, so treat it as abuse dampening, not a hard guarantee.

interface Bucket {
  hits: number[];
}

const globalForRateLimit = globalThis as unknown as { __jgsRateLimit?: Map<string, Bucket> };
const buckets = (globalForRateLimit.__jgsRateLimit ??= new Map<string, Bucket>());

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function consumeRateLimit(key: string, maxHits: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= maxHits) {
    buckets.set(key, bucket);
    const oldest = bucket.hits[0];
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
  }

  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { allowed: true, retryAfterSeconds: 0 };
}
