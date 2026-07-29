import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { inngest } from "@/lib/jobs/inngest";

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;
    const today = new Date();
    today.setHours(0,0,0,0);

    // Delete existing to force regeneration
    await withRls(orgId, async (tx) => {
      await tx.dailyBrief.deleteMany({ where: { organizationId: orgId, userId, date: today } });
    });

    try {
      await inngest.send({ name: "opspilot/generate.daily.brief", data: { orgId, userId, date: today.toISOString() } });
    } catch {}

    return NextResponse.json({ status: "refresh_queued" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
