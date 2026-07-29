import { checkRateLimit } from "./redis";

export async function enforceOrgRateLimit(orgId: string, action: string, limit = 60, windowSec = 60) {
  const key = `org:${orgId}:${action}`;
  const res = await checkRateLimit(key, limit, windowSec);
  if (!res.allowed) {
    throw new Error(`Rate limit exceeded for ${action}. Try again later.`);
  }
  return res;
}

export async function enforceUserRateLimit(userId: string, action: string, limit = 30, windowSec = 60) {
  const key = `user:${userId}:${action}`;
  const res = await checkRateLimit(key, limit, windowSec);
  if (!res.allowed) {
    throw new Error(`Rate limit exceeded for ${action}`);
  }
  return res;
}
