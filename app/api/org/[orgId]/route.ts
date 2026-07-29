import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { prisma, withRls } from "@/lib/prisma";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  autoAssignEnabled: z.boolean().optional(),
  briefSendTime: z.string().optional(),
});

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ organization: org });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, role } = await requireOrgAccess(params.orgId);
    if (role !== "OWNER" && role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const body = await req.json();
    const parsed = updateSchema.parse(body);
    const org = await withRls(orgId, async (tx) => tx.organization.update({ where: { id: orgId }, data: parsed }));
    return NextResponse.json({ organization: org });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
