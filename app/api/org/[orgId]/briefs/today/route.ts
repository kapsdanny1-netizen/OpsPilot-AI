import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { generateStructured, DailyBriefOutputSchema } from "@/lib/ai/gateway";
import { deterministicDailyBrief } from "@/lib/ai/fallback";
import { inngest } from "@/lib/jobs/inngest";

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existing = await withRls(orgId, async (tx) => tx.dailyBrief.findUnique({
      where: { organizationId_userId_date: { organizationId: orgId, userId, date: today } },
    }));

    if (existing) {
      return NextResponse.json({ brief: existing, source: "cache" });
    }

    // If not exists, try to generate synchronously for fast UX, or queue job
    try {
      const org = await withRls(orgId, async (tx) => tx.organization.findUnique({ where: { id: orgId } }));
      const user = await withRls(orgId, async (tx) => tx.user.findUnique({ where: { id: userId } }));
      const tasks = await withRls(orgId, async (tx) => tx.task.findMany({ where: { organizationId: orgId, status: { not: "DONE" } }, take: 50 }));
      const meetings = await withRls(orgId, async (tx) => {
        const start = new Date(today);
        const end = new Date(today);
        end.setHours(23, 59, 59, 999);
        return tx.meeting.findMany({ where: { organizationId: orgId, occurredAt: { gte: start, lte: end } } });
      });
      const kpis = await withRls(orgId, async (tx) => tx.kpiMetric.findMany({ where: { organizationId: orgId }, orderBy: { recordedAt: "desc" }, take: 20 }));

      let briefData: any;
      let modelUsed = "deterministic-fallback";
      let tokensUsed = 0;

      try {
        const result = await generateStructured({
          templateId: "daily_brief_v2",
          variables: {
            userName: (user as any)?.name || (user as any)?.email || "User",
            userEmail: (user as any)?.email,
            orgName: (org as any)?.name,
            date: today.toISOString(),
            timezone: "UTC",
            calendarEvents: JSON.stringify(meetings.map((m: any) => ({ title: m.title, time: m.occurredAt.toISOString() }))),
            openTasks: JSON.stringify(tasks.map((t: any) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate, status: t.status }))),
            kpiDeltas: JSON.stringify(kpis),
            emails: "[]",
          },
          orgId,
          userId,
          schema: DailyBriefOutputSchema,
        });
        briefData = result.data;
        modelUsed = result.raw.modelUsed;
        tokensUsed = result.raw.tokensUsed ?? 0;
      } catch (e) {
        console.warn("AI brief failed, fallback", e);
        briefData = deterministicDailyBrief({
          tasks: tasks.map((t: any) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate, status: t.status })),
          meetingsToday: meetings.map((m: any) => ({ title: m.title, time: m.occurredAt.toISOString() })),
          date: today.toISOString(),
        });
      }

      const content = `# Daily Brief for ${today.toDateString()}\n\n${briefData.summary}`;

      const saved = await withRls(orgId, async (tx) => tx.dailyBrief.upsert({
        where: { organizationId_userId_date: { organizationId: orgId, userId, date: today } },
        update: { content, structured: briefData, risks: briefData.risks, modelUsed, tokensUsed },
        create: { organizationId: orgId, userId, date: today, content, structured: briefData, risks: briefData.risks, modelUsed, tokensUsed },
      }));

      return NextResponse.json({ brief: saved, source: "generated" });
    } catch (e) {
      console.error("brief generation error", e);
      // Queue background job as fallback
      try {
        await inngest.send({ name: "opspilot/generate.daily.brief", data: { orgId, userId, date: today.toISOString() } });
      } catch {}
      return NextResponse.json({ status: "queued", message: "Brief generation queued" }, { status: 202 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
