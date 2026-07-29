import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { inngest } from "@/lib/jobs/inngest";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const orgs = await prisma.organization.findMany({ select: { id: true } });
    let queued = 0;
    for (const org of orgs) {
      try {
        await inngest.send({ name: "opspilot/detect.risks", data: { orgId: org.id } });
        queued++;
      } catch {}
    }
    return NextResponse.json({ queued });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
