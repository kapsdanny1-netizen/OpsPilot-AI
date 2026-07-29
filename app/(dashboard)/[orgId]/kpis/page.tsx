"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function KpisPage({ params }: { params: { orgId: string } }) {
  const [kpis, setKpis] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", value: "", target: "", unit: "" });

  async function load() {
    const res = await fetch(`/api/org/${params.orgId}/kpis`);
    const json = await res.json();
    setKpis(json.kpis || []);
  }

  useEffect(()=>{ load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/org/${params.orgId}/kpis`, {
      method: "POST",
      headers: { "Content-Type":"application/json" },
      body: JSON.stringify({ name: form.name, value: parseFloat(form.value), target: form.target?parseFloat(form.target):null, unit: form.unit||null }),
    });
    if (res.ok) { setForm({ name:"", value:"", target:"", unit:"" }); load(); }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">KPI Metrics</h1>
      <Card>
        <CardHeader><CardTitle>Add KPI</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={create} className="grid md:grid-cols-4 gap-4">
            <div className="space-y-2"><Label>Name</Label><Input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required placeholder="Tasks Completed" /></div>
            <div className="space-y-2"><Label>Value</Label><Input type="number" step="any" value={form.value} onChange={e=>setForm({...form, value:e.target.value})} required /></div>
            <div className="space-y-2"><Label>Target</Label><Input type="number" step="any" value={form.target} onChange={e=>setForm({...form, target:e.target.value})} /></div>
            <div className="space-y-2"><Label>Unit</Label><Input value={form.unit} onChange={e=>setForm({...form, unit:e.target.value})} placeholder="tasks, hours, %" /></div>
            <div className="md:col-span-4"><Button type="submit">Add</Button></div>
          </form>
        </CardContent>
      </Card>
      <div className="grid md:grid-cols-2 gap-4">
        {kpis.map(k=>(
          <Card key={k.id}>
            <CardHeader><CardTitle className="text-base">{k.name}</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{k.value}{k.unit&&` ${k.unit}`}</p>
              {k.target && <p className="text-sm text-muted-foreground">Target: {k.target} • {((k.value/k.target*100)-100).toFixed(1)}% {k.value>=k.target?"above":"below"}</p>}
              <p className="text-xs text-muted-foreground">{new Date(k.recordedAt).toLocaleString()}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
