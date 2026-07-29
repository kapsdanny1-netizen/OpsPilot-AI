import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  // Basic health check - no auth required
  let db = "unknown";
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = "ok";
  } catch (e: any) {
    db = `error: ${e.message}`;
  }

  const checks = {
    status: db === "ok" ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    version: process.env.VERCEL_GIT_COMMIT_SHA || "local",
    checks: {
      database: db,
      redis: process.env.UPSTASH_REDIS_REST_URL ? "configured" : "not_configured (fallback in-memory)",
      freellmapi: process.env.FREELLMAPI_BASE_URL || "http://localhost:3001/v1",
      stripe: process.env.STRIPE_SECRET_KEY ? "configured" : "mock",
      resend: process.env.RESEND_API_KEY ? "configured" : "mock",
      encryption_key: process.env.ENCRYPTION_KEY ? "set" : "missing",
    },
  };

  const status = checks.status === "ok" ? 200 : 503;
  return NextResponse.json(checks, { status });
}
