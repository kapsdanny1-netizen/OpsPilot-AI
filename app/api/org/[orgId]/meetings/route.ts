import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { CreateMeetingSchema } from "@/lib/validations/meeting";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const meetings = await withRls(orgId, async (tx) => tx.meeting.findMany({ where: { organizationId: orgId }, orderBy: { occurredAt: "desc" }, take: 100 }));
    return NextResponse.json({ meetings });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;
    const body = await req.json();
    const parsed = CreateMeetingSchema.parse(body);

    const meeting = await withRls(orgId, async (tx) => tx.meeting.create({
      data: {
        organizationId: orgId,
        title: parsed.title,
        occurredAt: new Date(parsed.occurredAt as any),
        transcriptText: parsed.transcriptText,
        transcriptUrl: parsed.transcriptUrl || null,
      }
    }));

    await logAudit({ organizationId: orgId, actorId: userId, action: "MEETING_UPLOADED", metadata: { meetingId: meeting.id } });

    return NextResponse.json({ meeting }, { status: 201 });
  } catch (e: any) {
    console.error("meeting create error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
