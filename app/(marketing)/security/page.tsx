export default function SecurityPage() {
  return (
    <div className="container py-24 max-w-3xl space-y-8">
      <h1 className="text-4xl font-bold">Security & Trust</h1>
      <p className="text-muted-foreground">OpsPilot AI is designed for enterprise trust from day one.</p>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Multi-tenancy</h2>
        <ul className="list-disc pl-6 space-y-2 text-sm">
          <li>Every query filters by organizationId at Prisma layer (middleware/extension) — entire tenant isolation tested via automated cross-org leakage tests before Phase 2.</li>
          <li>Postgres Row-Level Security policies keyed off <code>app.current_org_id</code> as defense-in-depth, set via transaction wrapper.</li>
          <li>Membership + role re-verified on every mutation — never UI-only hiding.</li>
        </ul>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Data protection</h2>
        <ul className="list-disc pl-6 space-y-2 text-sm">
          <li>Integration OAuth tokens encrypted at rest AES-256-GCM, key from KMS/env secret (ENCRYPTION_KEY).</li>
          <li>Audit log every AI-driven mutation and role/billing change.</li>
          <li>PII minimization in logs sent to analytics; PostHog/Sentry with sampling.</li>
          <li>Data export endpoint and org deletion workflow for GDPR.</li>
        </ul>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">AI Safety</h2>
        <ul className="list-disc pl-6 space-y-2 text-sm">
          <li>All AI calls via single gateway <code>lib/ai/gateway.ts</code> — provider swap, cost tracking, prompt versioning centralized.</li>
          <li>Every AI output that mutates data logged with source prompt + model + confidence.</li>
          <li>AI-generated content visually distinguished in UI (badge/icon).</li>
          <li>FreeLLMAPI proxy base URL must be public before deploy — localhost blocked on Vercel. Tracked in Phase 6 checklist.</li>
        </ul>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Operational</h2>
        <ul className="list-disc pl-6 space-y-2 text-sm">
          <li>Rate limit AI per org (credits) and per user (abuse) separately via Redis.</li>
          <li>P95 API &lt;400ms excl AI; AI generation &lt;8s streamed/polled.</li>
          <li>99.5% SLA target for Pro/Enterprise; Sentry + PostHog + structured logs.</li>
        </ul>
      </section>
    </div>
  );
}
