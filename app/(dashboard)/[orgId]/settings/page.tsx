"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function SettingsPage({ params }: { params: { orgId: string } }) {
  const [org, setOrg] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");

  async function load() {
    // Fetch org via members to infer? We need org details - we can fetch via prisma not available client side, so we use placeholder
    // For now fetch members and integrations
    const mRes = await fetch(`/api/org/${params.orgId}/members`);
    const mJson = await mRes.json();
    setMembers(mJson.members || []);

    const iRes = await fetch(`/api/org/${params.orgId}/integrations`);
    const iJson = await iRes.json();
    setIntegrations(iJson.integrations || []);

    // Try to get org from tasks endpoint? Hardcode? We'll fetch via dashboard data
    // For simplicity, fetch via /api/org/[orgId]/tasks and infer org from context? Actually we need explicit org endpoint
    // We'll create quick fetch to get org via server action later, for now use local storage
  }

  useEffect(()=>{ load(); }, []);

  async function invite() {
    const res = await fetch(`/api/org/${params.orgId}/members`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ email: inviteEmail }) });
    const json = await res.json();
    if (!res.ok) alert(json.error);
    else { setInviteEmail(""); load(); }
  }

  async function connectIntegration(provider: string) {
    const accessToken = prompt(`Enter mock access token for ${provider} (will be encrypted at rest):`);
    if (!accessToken) return;
    await fetch(`/api/org/${params.orgId}/integrations`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ provider, accessToken }) });
    load();
  }

  async function disconnect(provider: string) {
    if (!confirm(`Disconnect ${provider}?`)) return;
    await fetch(`/api/org/${params.orgId}/integrations?provider=${provider}`, { method: "DELETE" });
    load();
  }

  async function checkout(plan: string) {
    const res = await fetch(`/api/billing/checkout`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ plan, orgId: params.orgId }) });
    const json = await res.json();
    if (json.url) window.location.href = json.url;
    else alert(JSON.stringify(json));
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Tabs defaultValue="general">
        <TabsList><TabsTrigger value="general">General</TabsTrigger><TabsTrigger value="members">Members</TabsTrigger><TabsTrigger value="integrations">Integrations</TabsTrigger><TabsTrigger value="billing">Billing</TabsTrigger><TabsTrigger value="ai">AI</TabsTrigger></TabsList>

        <TabsContent value="general" className="space-y-4 mt-4">
          <Card><CardHeader><CardTitle>Organization</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><p>Slug: {params.orgId}</p><p>Plan details managed via Billing tab. Enterprise config JSON available for ENTERPRISE plan.</p></CardContent></Card>
          <Card><CardHeader><CardTitle>Data Management (GDPR)</CardTitle></CardHeader><CardContent className="space-y-3">
            <Button variant="outline" size="sm" onClick={()=>alert("Data export endpoint would produce JSON dump of all org data (tasks, meetings, briefs, kpis, audit logs).")}>Export org data</Button>
            <Button variant="destructive" size="sm" onClick={()=>{ if(confirm("Delete org? This is irreversible.")) alert("Deletion workflow would soft-delete then hard-delete after grace period, with audit log."); }}>Delete organization</Button>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="members" className="space-y-4 mt-4">
          <Card><CardHeader><CardTitle>Invite member</CardTitle></CardHeader><CardContent className="flex gap-2"><Input placeholder="email@company.com" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} /><Button onClick={invite}>Invite</Button></CardContent></Card>
          <Card><CardHeader><CardTitle>Members ({members.length})</CardTitle></CardHeader><CardContent className="space-y-2">{members.map((m:any)=><div key={m.id} className="flex justify-between items-center p-2 border rounded"><span className="text-sm">{m.user.name || m.user.email} ({m.user.email}) — {m.role}</span><Badge>{m.role}</Badge></div>)}</CardContent></Card>
        </TabsContent>

        <TabsContent value="integrations" className="space-y-4 mt-4">
          <Card><CardHeader><CardTitle>Connected integrations</CardTitle></CardHeader><CardContent className="space-y-3">
            {["google_calendar","outlook","gmail","slack"].map(provider=>{
              const connected = integrations.find(i=>i.provider===provider);
              return <div key={provider} className="flex justify-between items-center p-2 border rounded"><span className="text-sm font-medium">{provider} {connected ? <Badge variant="success" className="ml-2">Connected</Badge> : <Badge variant="outline">Not connected</Badge>}</span><div className="flex gap-2">{connected ? <Button size="sm" variant="outline" onClick={()=>disconnect(provider)}>Disconnect</Button> : <Button size="sm" onClick={()=>connectIntegration(provider)}>Connect</Button>}</div></div>
            })}
            <p className="text-xs text-muted-foreground">Tokens encrypted at rest with AES-256-GCM. Key from ENCRYPTION_KEY env.</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="billing" className="space-y-4 mt-4">
          <Card><CardHeader><CardTitle>Billing</CardTitle></CardHeader><CardContent className="space-y-3">
            <p className="text-sm">Seat-based + metered AI credits. Low balance alerts at 20%/5%.</p>
            <div className="flex gap-2">
              <Button size="sm" onClick={()=>checkout("STARTER")}>Upgrade to Starter $49</Button>
              <Button size="sm" onClick={()=>checkout("PRO")}>Upgrade to Pro $99</Button>
              <Button size="sm" variant="outline" onClick={()=>checkout("ENTERPRISE")}>Enterprise $299</Button>
            </div>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="ai" className="space-y-4 mt-4">
          <Card><CardHeader><CardTitle>AI Preferences</CardTitle></CardHeader><CardContent className="space-y-4">
            <div className="space-y-2"><Label>Auto-assign enabled</Label><p className="text-xs text-muted-foreground">When true, tasks auto-assign via LLM scoring. Otherwise suggestion requires one-click confirm.</p>
              <Select defaultValue="false" onValueChange={async (v)=>{
                // Update org autoAssignEnabled via direct API? For MVP we would have org PATCH endpoint, but we can mock
                alert(`Would set autoAssignEnabled=${v}. Implement PATCH /api/org/${params.orgId} to persist.`);
              }}><SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="false">Suggest only</SelectItem><SelectItem value="true">Auto-assign</SelectItem></SelectContent></Select>
            </div>
            <div className="space-y-2"><Label>Daily brief send time</Label><Input defaultValue="06:30" className="w-[200px]" /><p className="text-xs text-muted-foreground">Timezone-aware scheduling handled by Inngest cron: 6:30 AM per user local time.</p></div>
            <div className="p-3 rounded bg-muted text-xs"><p className="font-semibold">FreeLLMAPI Config</p><p>Base URL: {process.env.NEXT_PUBLIC_APP_URL ? "configured" : "http://localhost:3001/v1 (dev)"} — must be public before Phase 6 deploy (Vercel cannot reach localhost). Checklist item: replace with public VPS/container or tunnel for staging.</p><p>Gateway: lib/ai/gateway.ts — provider-agnostic, caching, rate limits, fallback, versioned prompts, recordUsage → creditBalance & AuditLog.</p></div>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
