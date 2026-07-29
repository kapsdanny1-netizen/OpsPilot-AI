import { Redis } from "@upstash/redis";

let redisClient: Redis | null = null;

export function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.warn("Upstash Redis not configured - caching/rate-limit will be in-memory fallback");
    return null;
  }
  redisClient = new Redis({ url, token });
  return redisClient;
}

// Simple in-memory fallback for local dev
const memCache = new Map<string, { value: any; expiresAt: number }>();
const memRate = new Map<string, { count: number; resetAt: number }>();

export async function cacheGet<T>(key: string): Promise<T | null> {
  const r = getRedis();
  if (r) {
    return (await r.get(key)) as T | null;
  }
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export async function cacheSet(key: string, value: any, ttlSec: number): Promise<void> {
  const r = getRedis();
  if (r) {
    await r.set(key, value, { ex: ttlSec });
    return;
  }
  memCache.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
}

export async function checkRateLimit(key: string, limit: number, windowSec: number): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const r = getRedis();
  if (r) {
    // Use fixed window via INCR
    const now = Date.now();
    const redisKey = `ratelimit:${key}`;
    const count = (await r.incr(redisKey)) as number;
    if (count === 1) {
      await r.expire(redisKey, windowSec);
    }
    const ttl = (await r.ttl(redisKey)) as number;
    return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetAt: now + ttl * 1000 };
  }
  // in-memory fallback
  const now = Date.now();
  const entry = memRate.get(key);
  if (!entry || now > entry.resetAt) {
    memRate.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return { allowed: true, remaining: limit - 1, resetAt: now + windowSec * 1000 };
  }
  entry.count += 1;
  return { allowed: entry.count <= limit, remaining: Math.max(0, limit - entry.count), resetAt: entry.resetAt };
}
