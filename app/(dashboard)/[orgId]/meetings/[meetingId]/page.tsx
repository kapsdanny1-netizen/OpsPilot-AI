import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function MeetingDetailPage({ params }: { params: { orgId: string; meetingId: string } }) {
  const { orgId } = await requireOrgAccess(params.orgId);
  const meeting = await withRls(orgId, async (tx) => tx.meeting.findUnique({ where: { id: params.meetingId }, include: { tasks: { include: { assignedTo: true } } } }));

  if (!meeting) return <div className="p-8">Meeting not found</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">{meeting.title}</h1>
        <Button asChild variant="outline" size="sm"><Link href={`/${params.orgId}/meetings`}>Back to meetings</Link></Button>
      </div>
      <div className="text-sm text-muted-foreground">{new Date(meeting.occurredAt).toLocaleString()} {meeting.processedAt && <Badge className="ml-2" variant="success">Processed {new Date(meeting.processedAt).toLocaleString()}</Badge>}</div>

      <Card>
        <CardHeader><CardTitle>Transcript</CardTitle></CardHeader>
        <CardContent><pre className="text-xs whitespace-pre-wrap bg-muted p-4 rounded max-h-[400px] overflow-auto">{meeting.transcriptText || "No transcript text"}</pre></CardContent>
      </Card>

      {meeting.summary && <Card><CardHeader><CardTitle>Summary</CardTitle></CardHeader><CardContent><p className="text-sm">{meeting.summary}</p></CardContent></Card>}

      <Card>
        <CardHeader><CardTitle>Extracted Action Items ({meeting.tasks.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {meeting.tasks.length===0 ? <p className="text-sm text-muted-foreground">No tasks extracted yet. Trigger extraction from list view.</p> : meeting.tasks.map((t:any)=><div key={t.id} className="p-3 border rounded flex justify-between"><div><p className="text-sm font-medium">{t.title}</p><p className="text-xs text-muted-foreground">{t.status} • {t.priority} {t.assignedTo && `• ${t.assignedTo.name || t.assignedTo.email}`}</p></div><Badge variant={t.aiConfidence && t.aiConfidence<0.7?"warning":"secondary"}>{t.aiConfidence ? `${Math.round(t.aiConfidence*100)}%` : "MANUAL"}</Badge></div>)}
        </CardContent>
      </Card>
    </div>
  );
}
