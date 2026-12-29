import { ApiError } from './errors';

interface Bucket {
  timestamps: number[];
}

const store = globalThis as unknown as { __twRateLimit?: Map<string, Bucket> };
if (!store.__twRateLimit) store.__twRateLimit = new Map<string, Bucket>();

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
  limit: number;
}

/**
 * Простое скользящее окно в памяти процесса (достаточно для одного инстанса).
 * Для мультиинстансового продакшена замените на Redis/Upstash — см. CONTEXT_HANDOFF.md.
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const map = store.__twRateLimit!;
  const now = Date.now();
  const bucket = map.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0];
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
      limit,
    };
  }
  bucket.timestamps.push(now);
  map.set(key, bucket);
  // ленивая уборка
  if (map.size > 5000) {
    for (const [k, b] of map) {
      if (b.timestamps.every((t) => now - t > 60 * 60 * 1000)) map.delete(k);
    }
  }
  return { ok: true, remaining: limit - bucket.timestamps.length, retryAfterSec: 0, limit };
}

export function enforceRateLimit(key: string, limit: number, windowMs: number, message?: string): void {
  const r = rateLimit(key, limit, windowMs);
  if (!r.ok) {
    const mins = Math.ceil(r.retryAfterSec / 60);
    throw new ApiError(
      429,
      message ?? `Слишком много попыток. Повторите через ${mins > 0 ? `${mins} мин.` : `${r.retryAfterSec} сек.`}`,
      { code: 'rate_limited', details: { retryAfterSec: r.retryAfterSec } },
    );
  }
}

export function resetRateLimits(): void {
  store.__twRateLimit!.clear();
}
