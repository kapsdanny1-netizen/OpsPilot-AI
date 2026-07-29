import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { inngest } from "@/lib/jobs/inngest";

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);

    // Compute risks on-demand deterministically (and optionally trigger AI nightly job)
    const tasks = await withRls(orgId, async (tx) => tx.task.findMany({ where: { organizationId: orgId, status: { not: "DONE" } } }));
    const kpis = await withRls(orgId, async (tx) => tx.kpiMetric.findMany({ where: { organizationId: orgId }, orderBy: { recordedAt: "desc" }, take: 50 }));
    const meetings = await withRls(orgId, async (tx) => tx.meeting.findMany({ where: { organizationId: orgId, processedAt: null, occurredAt: { lt: new Date(Date.now() - 7*24*60*60*1000) } } }));

    const risks: any[] = [];

    const blockedThreshold = Date.now() - 2*24*60*60*1000;
    const stuckBlocked = tasks.filter((t: any) => t.status === "BLOCKED" && new Date(t.updatedAt).getTime() < blockedThreshold);
    if (stuckBlocked.length) risks.push({ title: `${stuckBlocked.length} tasks BLOCKED >2 days`, severity: stuckBlocked.length>3?"high":"medium", relatedTaskIds: stuckBlocked.map((t:any)=>t.id), suggestedAction: "Review blockers" });

    const overdue = tasks.filter((t:any)=>t.dueDate && new Date(t.dueDate).getTime() < Date.now());
    if (overdue.length) risks.push({ title: `${overdue.length} overdue tasks`, severity: overdue.length>5?"high":"medium", relatedTaskIds: overdue.map((t:any)=>t.id), suggestedAction: "Reprioritize overdue" });

    const loadMap = new Map<string, number>();
    tasks.forEach((t:any)=>{ if (t.assignedToId) loadMap.set(t.assignedToId, (loadMap.get(t.assignedToId)||0)+1); });
    const avg = loadMap.size ? Array.from(loadMap.values()).reduce((a,b)=>a+b,0)/loadMap.size : 0;
    for (const [assignee,count] of loadMap.entries()) {
      if (count > avg*1.8 && count>5) risks.push({ title: `Overloaded assignee ${assignee}: ${count} tasks`, severity: count>avg*2.5?"high":"medium", relatedTaskIds: tasks.filter((t:any)=>t.assignedToId===assignee).map((t:any)=>t.id).slice(0,5), suggestedAction: "Redistribute" });
    }

    if (meetings.length) risks.push({ title: `${meetings.length} meetings with unresolved actions >1w`, severity: "low", relatedTaskIds: [], suggestedAction: "Process transcripts" });

    return NextResponse.json({ risks });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    await inngest.send({ name: "opspilot/detect.risks", data: { orgId } });
    return NextResponse.json({ status: "queued" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
