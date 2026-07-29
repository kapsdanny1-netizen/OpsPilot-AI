import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, Zap, Calendar, AlertTriangle, MessageSquare, BarChart3 } from "lucide-react";

export default function LandingPage() {
  return (
    <div>
      {/* Hero */}
      <section className="container py-24 md:py-32 grid md:grid-cols-2 gap-12 items-center">
        <div className="space-y-6">
          <Badge variant="info">New: AI Daily Brief + Risk Detection</Badge>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
            Replace <span className="text-primary">60 minutes</span> of triage with one AI brief
          </h1>
          <p className="text-lg text-muted-foreground">
            OpsPilot AI ingests your calendar, inbox, tasks, and KPIs to produce a prioritized daily plan, auto-assign work, and flag bottlenecks before they cause delays.
          </p>
          <div className="flex flex-wrap gap-4">
            <Button size="lg" asChild><Link href="/signup">Start 14-day free trial</Link></Button>
            <Button size="lg" variant="outline" asChild><Link href="#demo">Watch demo</Link></Button>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle className="h-4 w-4 text-green-600" /> No credit card required
            <span className="mx-2">•</span>
            <CheckCircle className="h-4 w-4 text-green-600" /> SOC2-ready
            <span className="mx-2">•</span>
            <CheckCircle className="h-4 w-4 text-green-600" /> 5-min setup
          </div>
        </div>
        <div className="relative">
          <div className="rounded-xl border bg-card shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Daily Brief • Today 6:30 AM</h3>
              <Badge variant="success">AI Generated</Badge>
            </div>
            <p className="text-sm">Good morning Alex — you have 12 open tasks, 3 meetings today. Top focus: Q3 roadmap review and unblocking marketing site deploy. 2 risks flagged.</p>
            <div className="space-y-2">
              <div className="p-3 rounded-lg bg-muted flex justify-between">
                <span className="text-sm font-medium">Fix onboarding flow blocked by API</span>
                <Badge variant="destructive">Critical</Badge>
              </div>
              <div className="p-3 rounded-lg bg-muted flex justify-between">
                <span className="text-sm font-medium">Prep for client sync 2PM</span>
                <Badge>High</Badge>
              </div>
            </div>
            <div className="flex gap-2">
              <div className="text-xs px-2 py-1 rounded bg-yellow-100 text-yellow-800">Risk: 3 tasks overdue</div>
              <div className="text-xs px-2 py-1 rounded bg-blue-100 text-blue-800">Focus block: 9-11am</div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 bg-muted/30 border-y">
        <div className="container space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-4">
            <h2 className="text-3xl font-bold">B2B ops, finally automated</h2>
            <p className="text-muted-foreground">Built for team leads, ops managers, and ICs who live in meetings, email, and task boards.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: Calendar, title: "Daily Brief Generator", desc: "6:30 AM personalized brief from calendar, tasks, emails, KPIs. Rule-based fallback ensures never empty." },
              { icon: Zap, title: "Smart Prioritization & Auto-Assign", desc: "Weighted rubric + LLM scoring. One-click confirm or full auto for orgs with autoAssignEnabled." },
              { icon: MessageSquare, title: "Meeting → Action Items", desc: "Upload transcripts, chunk >8k tokens, extract tasks, dedupe via embeddings, confidence threshold for review." },
              { icon: AlertTriangle, title: "Risk & Bottleneck Detector", desc: "Nightly job finds BLOCKED past SLA, overloaded assignees, KPI trends, stale meetings." },
              { icon: BarChart3, title: "KPI & Operational Visibility", desc: "KPI strip, risk panel, task board with live updates via realtime." },
              { icon: CheckCircle, title: "Multi-tenant & Secure", desc: "Row-level organizationId scoping + Postgres RLS defense-in-depth, audit logs, encrypted tokens." },
            ].map((f) => (
              <Card key={f.title}>
                <CardHeader>
                  <f.icon className="h-8 w-8 mb-2 text-primary" />
                  <CardTitle className="text-lg">{f.title}</CardTitle>
                </CardHeader>
                <CardContent><p className="text-sm text-muted-foreground">{f.desc}</p></CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container py-24 text-center space-y-6">
        <h2 className="text-3xl font-bold">Ready to pilot your ops?</h2>
        <p className="text-muted-foreground max-w-xl mx-auto">Join teams saving 5+ hours per week on triage. Start trial, connect calendar, get first brief in minutes.</p>
        <Button size="lg" asChild><Link href="/signup">Get started free</Link></Button>
        <p className="text-xs text-muted-foreground mt-2">Phase 0 Foundation → Production in 14 weeks per spec. AI gateway via FreeLLMAPI.</p>
      </section>
    </div>
  );
}
