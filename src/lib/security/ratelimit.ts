/**
 * Limitador de ventana fija.
 * - Con REDIS_URL: contador compartido en Redis (EasyPanel).
 * - Sin Redis: memoria del proceso. En serverless esto es por instancia y solo
 *   frena ráfagas; el límite real exige Redis.
 */
type Bucket = { count: number; resetAt: number };
const memory = new Map<string, Bucket>();

export type RateResult = { allowed: boolean; remaining: number; resetAt: number };

export function memoryLimit(key: string, limit: number, windowSeconds: number, now = Date.now()): RateResult {
  const b = memory.get(key);
  if (!b || b.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowSeconds * 1000 };
    memory.set(key, fresh);
    if (memory.size > 5000) {
      for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
    }
    return { allowed: true, remaining: limit - 1, resetAt: fresh.resetAt };
  }
  b.count += 1;
  return { allowed: b.count <= limit, remaining: Math.max(0, limit - b.count), resetAt: b.resetAt };
}

type RedisLike = { incr(k: string): Promise<number>; expire(k: string, s: number): Promise<number>; pttl(k: string): Promise<number> };
let redis: Promise<RedisLike | null> | undefined;

async function getRedis(): Promise<RedisLike | null> {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  redis ??= import("ioredis")
    .then(({ default: Redis }) => new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: false }) as unknown as RedisLike)
    .catch(() => null);
  return redis;
}

export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<RateResult> {
  const r = await getRedis();
  if (r) {
    try {
      const k = `rl:${key}`;
      const count = await r.incr(k);
      if (count === 1) await r.expire(k, windowSeconds);
      const ttl = await r.pttl(k);
      return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetAt: Date.now() + Math.max(ttl, 0) };
    } catch {
      // Redis caído: no dejar la puerta abierta, degradar a memoria.
    }
  }
  return memoryLimit(key, limit, windowSeconds);
}
