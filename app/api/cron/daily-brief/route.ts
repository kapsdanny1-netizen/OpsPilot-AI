import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { inngest } from "@/lib/jobs/inngest";

// Cron invoked by Vercel crons or external scheduler
// GET /api/cron/daily-brief?org=all  -> triggers for all users due now
// Secured via CRON_SECRET header

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgParam = req.nextUrl.searchParams.get("org") || "all";

  // Find users whose briefSendTime matches now (simplified: 06:30 UTC for demo)
  // In production, per-user timezone logic: calculate local 6:30 AM
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    let orgs;
    if (orgParam === "all") {
      orgs = await prisma.organization.findMany({ select: { id: true } });
    } else {
      orgs = [{ id: orgParam }];
    }

    let queued = 0;
    for (const org of orgs) {
      const memberships = await prisma.membership.findMany({ where: { organizationId: org.id }, select: { userId: true } });
      for (const m of memberships) {
        try {
          await inngest.send({
            name: "opspilot/generate.daily.brief",
            data: { orgId: org.id, userId: m.userId, date: today.toISOString() },
          });
          queued++;
        } catch (e) {
          console.warn("Failed to queue brief", e);
        }
      }
    }

    return NextResponse.json({ queued, date: today.toISOString() });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
