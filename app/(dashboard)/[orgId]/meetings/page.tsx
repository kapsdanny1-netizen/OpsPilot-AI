"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export default function MeetingsPage({ params }: { params: { orgId: string } }) {
  const [meetings, setMeetings] = useState<any[]>([]);
  const [form, setForm] = useState({ title: "", occurredAt: new Date().toISOString().slice(0,16), transcriptText: "" });
  const [processing, setProcessing] = useState<string | null>(null);

  async function load() {
    const res = await fetch(`/api/org/${params.orgId}/meetings`);
    const json = await res.json();
    setMeetings(json.meetings || []);
  }

  useEffect(()=>{ load(); }, []);

  async function createMeeting(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/org/${params.orgId}/meetings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: form.title, occurredAt: new Date(form.occurredAt).toISOString(), transcriptText: form.transcriptText }),
    });
    if (res.ok) { setForm({ title: "", occurredAt: new Date().toISOString().slice(0,16), transcriptText: "" }); load(); }
    else { const j=await res.json(); alert(j.error); }
  }

  async function processMeeting(id: string) {
    setProcessing(id);
    await fetch(`/api/org/${params.orgId}/meetings/${id}/process`, { method: "POST" });
    setTimeout(()=>{ load(); setProcessing(null); }, 2000);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Meetings</h1>

      <Card>
        <CardHeader><CardTitle>Upload transcript</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={createMeeting} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Title</Label><Input value={form.title} onChange={e=>setForm({...form, title:e.target.value})} required placeholder="Q3 Planning Sync" /></div>
              <div className="space-y-2"><Label>Occurred At</Label><Input type="datetime-local" value={form.occurredAt} onChange={e=>setForm({...form, occurredAt:e.target.value})} required /></div>
            </div>
            <div className="space-y-2"><Label>Transcript (paste text, over 8k tokens will be chunked)</Label><Textarea value={form.transcriptText} onChange={e=>setForm({...form, transcriptText:e.target.value})} rows={8} placeholder="Paste transcript here..." /></div>
            <Button type="submit">Upload meeting</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4">
        {meetings.map(m=>(
          <Card key={m.id}>
            <CardHeader className="flex flex-row justify-between">
              <CardTitle className="text-base">{m.title} <span className="text-xs font-normal text-muted-foreground">{new Date(m.occurredAt).toLocaleString()}</span></CardTitle>
              {m.processedAt ? <Badge variant="success">Processed</Badge> : <Badge variant="outline">Not processed</Badge>}
            </CardHeader>
            <CardContent className="space-y-2">
              {m.summary && <p className="text-sm">{m.summary}</p>}
              {m.transcriptText && <p className="text-xs text-muted-foreground line-clamp-3">{m.transcriptText.slice(0,300)}...</p>}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={()=>processMeeting(m.id)} disabled={!!processing}>{processing===m.id?"Processing...":"Extract action items (AI)"}</Button>
                <Button size="sm" variant="ghost" onClick={async()=>{ if(confirm("Delete?")){ await fetch(`/api/org/${params.orgId}/meetings/${m.id}`, {method:"DELETE"}); load(); } }}>Delete</Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {meetings.length===0 && <p className="text-sm text-muted-foreground">No meetings yet. Upload a transcript to test Meeting-to-Action converter.</p>}
      </div>
    </div>
  );
}
