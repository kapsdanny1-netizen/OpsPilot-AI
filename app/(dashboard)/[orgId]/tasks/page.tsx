"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Task = any;

export default function TasksPage({ params }: { params: { orgId: string } }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [filterPriority, setFilterPriority] = useState("ALL");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list"|"kanban">("list");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", priority: "MEDIUM", dueDate: "" });

  async function load() {
    const qs = new URLSearchParams();
    if (filterStatus !== "ALL") qs.set("status", filterStatus);
    if (filterPriority !== "ALL") qs.set("priority", filterPriority);
    if (search) qs.set("search", search);
    const res = await fetch(`/api/org/${params.orgId}/tasks?${qs.toString()}`);
    const json = await res.json();
    setTasks(json.tasks || []);
  }

  useEffect(() => { load(); }, [filterStatus, filterPriority]);

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const res = await fetch(`/api/org/${params.orgId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null }),
    });
    const json = await res.json();
    if (res.ok) {
      setForm({ title: "", description: "", priority: "MEDIUM", dueDate: "" });
      load();
    } else alert(json.error);
    setCreating(false);
  }

  async function updateStatus(id: string, status: string) {
    await fetch(`/api/org/${params.orgId}/tasks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    load();
  }

  const columns = ["TODO","IN_PROGRESS","BLOCKED","DONE"];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Tasks</h1>
        <div className="flex gap-2">
          <Tabs value={view} onValueChange={(v)=>setView(v as any)}><TabsList><TabsTrigger value="list">List</TabsTrigger><TabsTrigger value="kanban">Kanban</TabsTrigger></TabsList></Tabs>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Create task</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={createTask} className="grid md:grid-cols-4 gap-4">
            <div className="md:col-span-2 space-y-2"><Label>Title</Label><Input value={form.title} onChange={e=>setForm({...form, title: e.target.value})} required placeholder="What needs to be done?" /></div>
            <div className="space-y-2"><Label>Priority</Label>
              <Select value={form.priority} onValueChange={v=>setForm({...form, priority: v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="LOW">Low</SelectItem><SelectItem value="MEDIUM">Medium</SelectItem><SelectItem value="HIGH">High</SelectItem><SelectItem value="CRITICAL">Critical</SelectItem></SelectContent></Select>
            </div>
            <div className="space-y-2"><Label>Due date</Label><Input type="date" value={form.dueDate} onChange={e=>setForm({...form, dueDate: e.target.value})} /></div>
            <div className="md:col-span-4 space-y-2"><Label>Description</Label><Textarea value={form.description} onChange={e=>setForm({...form, description: e.target.value})} placeholder="Optional details..." /></div>
            <div className="md:col-span-4"><Button type="submit" disabled={creating}>{creating?"Creating...":"Create"}</Button></div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6 flex flex-wrap gap-4">
          <div className="flex gap-2 items-center">
            <Label>Status</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}><SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All</SelectItem><SelectItem value="TODO">Todo</SelectItem><SelectItem value="IN_PROGRESS">In Progress</SelectItem><SelectItem value="BLOCKED">Blocked</SelectItem><SelectItem value="DONE">Done</SelectItem></SelectContent></Select>
          </div>
          <div className="flex gap-2 items-center">
            <Label>Priority</Label>
            <Select value={filterPriority} onValueChange={setFilterPriority}><SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All</SelectItem><SelectItem value="LOW">Low</SelectItem><SelectItem value="MEDIUM">Medium</SelectItem><SelectItem value="HIGH">High</SelectItem><SelectItem value="CRITICAL">Critical</SelectItem></SelectContent></Select>
          </div>
          <div className="flex gap-2 items-center">
            <Input placeholder="Search..." value={search} onChange={e=>setSearch(e.target.value)} className="w-[200px]" />
            <Button variant="outline" onClick={load}>Search</Button>
          </div>
        </CardContent>
      </Card>

      {view==="list" ? (
        <div className="space-y-2">
          {tasks.map((t)=><div key={t.id} className="p-4 border rounded-lg bg-card flex justify-between">
            <div>
              <div className="font-medium flex gap-2 items-center">{t.title} {t.source!=="MANUAL" && <Badge variant="info">{t.source}</Badge>} {t.aiRationale && <Badge variant="outline" title={t.aiRationale}>AI</Badge>}</div>
              <div className="text-xs text-muted-foreground">{t.status} • {t.priority} {t.dueDate && `• Due ${new Date(t.dueDate).toLocaleDateString()}`} {t.assignedTo && `• ${t.assignedTo.name || t.assignedTo.email}`}</div>
              {t.description && <p className="text-sm mt-1 text-muted-foreground">{t.description.slice(0,200)}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <Select value={t.status} onValueChange={v=>updateStatus(t.id, v)}><SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger><SelectContent>{columns.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
              <Badge variant={t.priority==="CRITICAL"?"destructive": t.priority==="HIGH"?"warning":"secondary"}>{t.priority}</Badge>
            </div>
          </div>)}
        </div>
      ) : (
        <div className="grid md:grid-cols-4 gap-4">
          {columns.map(col=>(
            <div key={col} className="space-y-2">
              <h3 className="font-semibold text-sm">{col} ({tasks.filter(t=>t.status===col).length})</h3>
              <div className="space-y-2">
                {tasks.filter(t=>t.status===col).map(t=>(
                  <div key={t.id} className="p-3 border rounded bg-card">
                    <p className="text-sm font-medium">{t.title}</p>
                    <div className="flex gap-1 mt-1"><Badge variant="outline" className="text-[10px]">{t.priority}</Badge>{t.assignedTo && <Badge variant="secondary" className="text-[10px]">{t.assignedTo.name?.[0] || t.assignedTo.email[0]}</Badge>}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
