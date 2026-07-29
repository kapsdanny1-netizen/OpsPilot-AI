import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { z } from "zod";

const createKpiSchema = z.object({
  name: z.string().min(1),
  value: z.number(),
  target: z.number().optional().nullable(),
  unit: z.string().optional().nullable(),
});

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const kpis = await withRls(orgId, async (tx) => tx.kpiMetric.findMany({ where: { organizationId: orgId }, orderBy: { recordedAt: "desc" }, take: 100 }));
    return NextResponse.json({ kpis });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const body = await req.json();
    const parsed = createKpiSchema.parse(body);
    const kpi = await withRls(orgId, async (tx) => tx.kpiMetric.create({
      data: {
        organizationId: orgId,
        name: parsed.name,
        value: parsed.value,
        target: parsed.target ?? null,
        unit: parsed.unit ?? null,
      }
    }));
    return NextResponse.json({ kpi }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
