import { requireOrgAccess } from "@/lib/auth";
import { prisma, withRls } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function OrgDashboard({ params }: { params: { orgId: string } }) {
  const { orgId, session } = await requireOrgAccess(params.orgId);
  // @ts-ignore
  const userId = session.user.id as string;

  const today = new Date();
  today.setHours(0,0,0,0);

  const [org, tasks, brief, risksRes, kpis, meetings] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId } }),
    withRls(orgId, async (tx) => tx.task.findMany({ where: { organizationId: orgId, status: { not: "DONE" } }, orderBy: [{ priority: "desc" }, { dueDate: "asc" }], take: 20, include: { assignedTo: true } })),
    withRls(orgId, async (tx) => tx.dailyBrief.findUnique({ where: { organizationId_userId_date: { organizationId: orgId, userId, date: today } } })),
    fetch(`${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/org/${orgId}/risks`, { cache: "no-store", headers: { cookie: "" } }).then(r=>r.json()).catch(()=>({ risks: [] })),
    withRls(orgId, async (tx) => tx.kpiMetric.findMany({ where: { organizationId: orgId }, orderBy: { recordedAt: "desc" }, take: 4 })),
    withRls(orgId, async (tx) => {
      const start = new Date(today);
      const end = new Date(today);
      end.setHours(23,59,59,999);
      return tx.meeting.findMany({ where: { organizationId: orgId, occurredAt: { gte: start, lte: end } } });
    }),
  ]);

  // Risks fallback if api fetch fails (server component not having cookie)
  let risks: any[] = risksRes?.risks || [];
  if (risks.length === 0) {
    const blocked = (tasks as any[]).filter((t: any) => t.status === "BLOCKED");
    const overdue = (tasks as any[]).filter((t: any) => t.dueDate && new Date(t.dueDate).getTime() < Date.now());
    if (overdue.length) risks.push({ title: `${overdue.length} overdue`, severity: "medium", relatedTaskIds: overdue.map((t: any)=>t.id) });
    if (blocked.length) risks.push({ title: `${blocked.length} blocked`, severity: "high", relatedTaskIds: blocked.map((t: any)=>t.id) });
  }

  return (
    <div className="space-y-6">
      {/* Brief */}
      <Card>
        <CardHeader className="flex flex-row justify-between items-center">
          <CardTitle>Daily Brief — {today.toDateString()} {brief ? <Badge variant="success" className="ml-2">AI Generated</Badge> : <Badge variant="outline">No brief yet</Badge>}</CardTitle>
          <div className="flex gap-2">
            <form action={async () => {
              "use server";
              const { requireOrgAccess } = await import("@/lib/auth");
              const { withRls } = await import("@/lib/prisma");
              const { inngest } = await import("@/lib/jobs/inngest");
              const { orgId, session } = await requireOrgAccess(params.orgId);
              // @ts-ignore
              const userId = session.user.id;
              const today = new Date(); today.setHours(0,0,0,0);
              await withRls(orgId, async (tx) => tx.dailyBrief.deleteMany({ where: { organizationId: orgId, userId, date: today } }));
              try { await inngest.send({ name: "opspilot/generate.daily.brief", data: { orgId, userId, date: today.toISOString() } }); } catch {}
            }}>
              <Button size="sm" variant="outline" type="submit">Refresh Brief</Button>
            </form>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {brief ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed">{(brief.structured as any)?.summary || brief.content}</p>
              {(brief.structured as any)?.topPriorities && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Top Priorities</h4>
                  <ul className="space-y-1">
                    {(brief.structured as any).topPriorities.map((p: any, i: number) => {
                      const task = tasks.find(t => t.id === p.taskId);
                      return <li key={i} className="text-sm flex gap-2"><span className="font-medium">{task?.title || p.taskId}:</span><span className="text-muted-foreground">{p.reason}</span></li>;
                    })}
                  </ul>
                </div>
              )}
              {(brief.structured as any)?.risks && (brief.structured as any).risks.length>0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Risks</h4>
                  <div className="flex flex-wrap gap-2">
                    {(brief.structured as any).risks.map((r: any, i: number) => <Badge key={i} variant={r.severity==="high"?"destructive": r.severity==="medium"?"warning":"outline"}>{r.title}</Badge>)}
                  </div>
                </div>
              )}
              {(brief.structured as any)?.suggestedFocusBlocks && (
                <div>
                  <h4 className="font-semibold text-sm mb-2">Focus Blocks</h4>
                  <div className="flex gap-2 flex-wrap">
                    {(brief.structured as any).suggestedFocusBlocks.map((b: any,i:number)=><div key={i} className="text-xs border rounded px-2 py-1 bg-muted">{b.start}-{b.end}: {b.reason}</div>)}
                  </div>
                </div>
              )}
              <p className="text-xs text-muted-foreground">Model: {brief.modelUsed} • Tokens: {brief.tokensUsed} • {new Date(brief.createdAt).toLocaleTimeString()}</p>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">
              <p>No brief generated yet for today. Click Refresh to generate. In production this runs via scheduled job at {org?.briefSendTime || "06:30"}.</p>
              <div className="mt-4 p-4 rounded bg-muted">
                <p className="font-medium">Deterministic fallback preview (rule-based):</p>
                <ul className="mt-2 space-y-1">
                  {(tasks as any[]).slice(0,3).map((t: any)=><li key={t.id}>• {t.title} — {t.priority}</li>)}
                </ul>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader className="flex flex-row justify-between"><CardTitle>Task Board</CardTitle><Button asChild size="sm" variant="outline"><Link href={`/${params.orgId}/tasks`}>View all</Link></Button></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {(tasks as any[]).length===0 && <p className="text-sm text-muted-foreground">No open tasks.</p>}
                {(tasks as any[]).map((t: any)=>(
                  <div key={t.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <div className="font-medium text-sm flex items-center gap-2">
                        {t.title} {t.source !== "MANUAL" && <Badge variant="info" className="text-[10px]">{t.source}</Badge>} {t.aiConfidence && <Badge variant="outline" className="text-[10px]">AI {Math.round(t.aiConfidence*100)}%</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">{t.status} • {t.priority} {t.dueDate && `• Due ${new Date(t.dueDate).toLocaleDateString()}`} {t.assignedTo && `• ${t.assignedTo.name || t.assignedTo.email}`}</div>
                    </div>
                    <Badge variant={t.priority==="CRITICAL"?"destructive": t.priority==="HIGH"?"warning":"secondary"}>{t.priority}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Risks</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {risks.length===0 ? <p className="text-sm text-muted-foreground">No risks detected.</p> : risks.map((r:any,i:number)=>(
                <div key={i} className="p-3 rounded border">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">{r.title}</span>
                    <Badge variant={r.severity==="high"?"destructive": r.severity==="medium"?"warning":"outline"}>{r.severity}</Badge>
                  </div>
                  {r.suggestedAction && <p className="text-xs text-muted-foreground mt-1">{r.suggestedAction}</p>}
                </div>
              ))}
              <Button asChild variant="outline" size="sm" className="w-full"><Link href={`/${params.orgId}/risks`}>Open Risk Panel</Link></Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>KPIs</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {kpis.map((k:any)=>(
                <div key={k.id} className="flex justify-between text-sm">
                  <span>{k.name}</span>
                  <span className="font-medium">{k.value}{k.unit ? ` ${k.unit}` : ""} {k.target ? `/ ${k.target}` : ""}</span>
                </div>
              ))}
              {kpis.length===0 && <p className="text-sm text-muted-foreground">No KPIs yet.</p>}
              <Button asChild variant="ghost" size="sm" className="w-full"><Link href={`/${params.orgId}/kpis`}>Manage KPIs</Link></Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Today&apos;s Meetings</CardTitle></CardHeader>
            <CardContent>
              {meetings.length===0 ? <p className="text-sm text-muted-foreground">No meetings today.</p> : meetings.map((m:any)=><div key={m.id} className="text-sm py-1">{new Date(m.occurredAt).toLocaleTimeString()} — {m.title}</div>)}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
