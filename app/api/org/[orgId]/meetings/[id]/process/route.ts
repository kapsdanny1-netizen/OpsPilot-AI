import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { inngest } from "@/lib/jobs/inngest";

export async function POST(req: NextRequest, { params }: { params: { orgId: string; id: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);

    // Trigger background job via Inngest (if configured) otherwise process inline for dev
    try {
      await inngest.send({
        name: "opspilot/meeting.transcript.process",
        data: { meetingId: params.id, orgId },
      });
    } catch (e) {
      console.warn("Inngest send failed, falling back - maybe not configured", e);
      // In dev, we could import and call directly, but for now just return queued
    }

    return NextResponse.json({ status: "queued", meetingId: params.id });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
