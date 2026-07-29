import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

const plans = [
  { name: "Trial", price: "$0", period: "/14 days", features: ["5 seats", "1,000 AI credits", "Daily brief", "Task board"], cta: "Start trial", popular: false },
  { name: "Starter", price: "$49", period: "/mo + per seat", features: ["10 seats included", "5,000 AI credits", "All AI features", "Calendar integration", "Email support"], cta: "Choose Starter", popular: false },
  { name: "Pro", price: "$99", period: "/mo + per seat", features: ["50 seats", "25,000 AI credits", "Risk detection", "Realtime dashboard", "KPI tracking", "Priority support"], cta: "Choose Pro", popular: true },
  { name: "Enterprise", price: "$299", period: "/mo custom", features: ["500 seats", "Flat usage cap", "SAML SSO", "On-prem option", "Custom agents", "Dedicated CSM"], cta: "Contact sales", popular: false },
];

export default function PricingPage() {
  return (
    <div className="container py-24 space-y-12">
      <div className="text-center space-y-4 max-w-2xl mx-auto">
        <h1 className="text-4xl font-bold">Simple, seat + usage pricing</h1>
        <p className="text-muted-foreground">Per-seat subscriptions plus metered AI credits. Enterprise bypasses metering with negotiated caps.</p>
      </div>
      <div className="grid md:grid-cols-4 gap-6">
        {plans.map((p) => (
          <Card key={p.name} className={p.popular ? "border-primary shadow-lg scale-[1.02]" : ""}>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>{p.name}</CardTitle>
                {p.popular && <Badge>Most popular</Badge>}
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold">{p.price}</span>
                <span className="text-sm text-muted-foreground">{p.period}</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2"><span>✓</span> {f}</li>
                ))}
              </ul>
              <Button className="w-full" variant={p.popular ? "default" : "outline"} asChild><Link href="/signup">{p.cta}</Link></Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="text-center text-sm text-muted-foreground">
        <p>AI credits: 1 credit ≈ 1 token. Brief ~500-1500 tokens. Transcript processing ~2k-8k. Low balance triggers in-app upsell at 20%/5% remaining.</p>
        <p className="mt-2">All plans include Postgres RLS, audit logs, encrypted token storage, GDPR export/deletion.</p>
      </div>
    </div>
  );
}
