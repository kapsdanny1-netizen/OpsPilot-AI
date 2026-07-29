import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";

export async function GET(req: NextRequest, { params }: { params: { orgId: string; id: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const meeting = await withRls(orgId, async (tx) => tx.meeting.findUnique({ where: { id: params.id }, include: { tasks: true } }));
    if (!meeting) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ meeting });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { orgId: string; id: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    await withRls(orgId, async (tx) => tx.meeting.delete({ where: { id: params.id } }));
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
