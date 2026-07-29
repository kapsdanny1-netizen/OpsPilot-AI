"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function RisksPage({ params }: { params: { orgId: string } }) {
  const [risks, setRisks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/org/${params.orgId}/risks`);
    const json = await res.json();
    setRisks(json.risks || []);
    setLoading(false);
  }

  useEffect(()=>{ load(); }, []);

  async function trigger() {
    await fetch(`/api/org/${params.orgId}/risks`, { method: "POST" });
    setTimeout(load, 1000);
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Risks & Bottlenecks</h1>
        <Button variant="outline" size="sm" onClick={trigger}>Run detection now</Button>
      </div>

      <Card>
        <CardHeader><CardTitle>Detected risks ({risks.length})</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {loading ? <p className="text-sm">Loading...</p> :
            risks.length===0 ? <p className="text-sm text-muted-foreground">No risks. All clear! Nightly job runs at midnight and flags BLOCKED past SLA, overdue, overloaded assignees, KPI trending down, stale meetings.</p> :
            risks.map((r,i)=><div key={i} className="p-4 border rounded-lg">
              <div className="flex justify-between"><span className="font-medium text-sm">{r.title}</span><Badge variant={r.severity==="high"?"destructive": r.severity==="medium"?"warning":"outline"}>{r.severity}</Badge></div>
              {r.suggestedAction && <p className="text-xs text-muted-foreground mt-1">Suggested: {r.suggestedAction}</p>}
              {r.relatedTaskIds?.length>0 && <p className="text-xs mt-1">Related: {r.relatedTaskIds.slice(0,3).join(", ")}</p>}
            </div>)
          }
        </CardContent>
      </Card>
    </div>
  );
}
