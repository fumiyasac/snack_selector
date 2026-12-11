import type { Clock } from './types';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  clock: Clock;
}

// ユーザー毎のインメモリ・スライディングウィンドウ形レート制限。
// テストで時計を注入できるようにする。
export class RateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(private readonly opts: RateLimiterOptions) {}

  // allowed=true なら消費して許可、false なら拒否 (retryAfterSec も返す)
  tryAcquire(key: string): { allowed: true } | { allowed: false; retryAfterSec: number } {
    const now = this.opts.clock.nowMs();
    const windowStart = now - this.opts.windowMs;
    const bucket = (this.buckets.get(key) ?? []).filter((t) => t > windowStart);

    if (bucket.length >= this.opts.maxRequests) {
      const oldest = bucket[0];
      const retryAfterMs = oldest + this.opts.windowMs - now;
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
    }

    bucket.push(now);
    this.buckets.set(key, bucket);
    return { allowed: true };
  }
}
