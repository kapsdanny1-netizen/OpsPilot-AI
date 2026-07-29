# OpsPilot AI — Production Build

Multi-tenant B2B SaaS operations hub. Replaces 30–60 minutes of manual daily triage with a single AI-generated daily brief, smart task routing, meeting-to-action extraction, and risk/bottleneck detection.

Built per the Master Prompt spec (Phase 0–6).

## Tech Stack (authoritative)

- **Framework**: Next.js 14+ App Router, Server Components, Server Actions
- **Language**: TypeScript (strict mode)
- **UI**: Tailwind CSS + shadcn/ui, Radix primitives
- **Auth**: Auth.js (NextAuth v5) with Credentials + Google + Microsoft Entra ID (SSO-ready)
- **DB**: PostgreSQL (Neon/Supabase/RDS) + Prisma ORM + Postgres RLS as defense-in-depth
- **Jobs**: Inngest (daily brief generation, transcript processing, risk detection)
- **Realtime**: In-memory hub with Supabase Realtime/Pusher swap via `lib/realtime.ts`
- **AI**: FreeLLMAPI local proxy (OpenAI/Anthropic-compatible) via provider-agnostic gateway `lib/ai/gateway.ts`
- **Cache/Queue**: Redis (Upstash) for rate limiting, caching
- **Storage**: S3-compatible (Cloudflare R2) for transcript uploads
- **Payments**: Stripe (seat-based + metered AI credits)
- **Email**: Resend/Postmark
- **Observability**: Sentry + PostHog + structured logs
- **Hosting**: Vercel + managed Postgres + Redis; Docker fallback for enterprise
- **Testing**: Vitest (unit), Playwright (e2e), Zod contract tests

## Architecture Overview

```
Next.js App (App Router) -> API Routes (/app/api/*) -> DB (Postgres RLS) + Background Jobs (Inngest) -> AI Gateway (FreeLLMAPI adapter)
```

Key rules:
1. Every DB query in tenant tables filters by `organizationId` — enforced at Prisma wrapper layer + Postgres RLS second line.
2. All AI calls go through `lib/ai/gateway.ts` only — centralized cost tracking, caching, prompt versioning.
3. Long-running AI never blocks request/response — dispatched to Inngest, streamed/polled via realtime.
4. Every AI mutation logged with source prompt + model + confidence.

## Quick Start

1. Clone & install:
```bash
git clone <repo>
cd OpsPilot-AI
npm install
cp .env.example .env.local
# Edit .env.local with your DATABASE_URL etc.
```

2. Setup DB:
```bash
# For local Postgres via docker:
docker-compose up -d  # see docker-compose.yml if added

# Push schema (dev without migrations):
npm run db:push
# Or create migration:
npm run db:migrate

# Seed demo data:
npm run db:seed
# Login: demo@opspilot.ai / password123
```

3. Run FreeLLMAPI proxy:
```bash
# This repo expects a proxy exposing OpenAI-compatible API
# Example: run FreeLLMAPI binary locally on port 3001
export FREELLMAPI_BASE_URL="http://localhost:3001/v1"
export FREELLMAPI_API_KEY="sk-local-key"
export FREELLMAPI_PROTOCOL="openai"
export FREELLMAPI_MODEL_OPENAI="gpt-4o-mini"
export FREELLMAPI_MODEL_ANTHROPIC="claude-sonnet-4-6"
# Start your proxy...
```

> ⚠️ **Production Blocker tracked in Phase 6**: `localhost` is not reachable from Vercel serverless. Before deploy, deploy FreeLLMAPI proxy to public VPS/container or use Cloudflare Tunnel for staging only. Set `FREELLMAPI_BASE_URL` to public URL in Vercel env.

4. Dev server:
```bash
npm run dev
# Open http://localhost:3000
```

## Database Schema

See `prisma/schema.prisma`. Core models: Organization, User, Membership, Task, Meeting, KpiMetric, DailyBrief, Integration, AuditLog, Account, Session.

RLS policies in `lib/rls.ts` - apply via migration SQL. Policies enforce `organizationId = current_setting('app.current_org_id')`.

## AI Gateway (FreeLLMAPI)

Single module `lib/ai/gateway.ts`:

- `generate({ templateId, variables, orgId, maxTokens })` - protocol-aware (openai vs anthropic), retries only 429/5xx, fallback to OPENAI_API_KEY if configured
- `generateStructured()` - JSON-validated via Zod (daily brief, meeting actions, risks)
- `embed()` - for semantic dedupe (threshold 0.88, Jaccard fallback)
- `recordUsage()` - decrements `Organization.creditBalance`, logs AuditLog

Templates versioned in `lib/ai/templates.ts` - `daily_brief_v1/v2`, `task_prioritization_v1`, `meeting_action_extraction_v1/v2`, `risk_detection_v1`.

Fallback deterministic brief in `lib/ai/fallback.ts` ensures dashboard never empty if AI fails.

Endpoints confirmed:
- `/v1/chat/completions` (OpenAI)
- `/v1/messages` (Anthropic)
- `/v1/embeddings` (model auto)
- `/v1/responses` (optional)

## API Routes

```
/api/auth/*  Auth.js handlers
/api/org/[orgId]/tasks  GET, POST
/api/org/[orgId]/tasks/[id]  GET, PATCH, DELETE
/api/org/[orgId]/meetings  GET, POST
/api/org/[orgId]/meetings/[id]/process  POST (trigger extraction job)
/api/org/[orgId]/kpis  GET, POST
/api/org/[orgId]/briefs/today  GET
/api/org/[orgId]/briefs/refresh  POST
/api/org/[orgId]/risks  GET, POST
/api/org/[orgId]/integrations  GET, POST, DELETE
/api/org/[orgId]/members  GET, POST (invite), PATCH (role)
/api/billing/checkout  POST
/api/billing/webhook  POST
/api/inngest  Inngest serve
```

All routes Zod-validated, orgId derived from session + membership, rate-limited via Redis.

## UI Scope (MVP)

- Marketing site: landing, pricing, security
- Onboarding: signup -> create/join org -> connect integration -> sample brief
- Dashboard home: today's AI brief, task board (kanban+list toggle), risk panel, KPI strip
- Task management: full CRUD, filters, bulk actions
- Meetings: upload/list transcripts, extracted action items, approve low-confidence
- Risks panel: severity, linked tasks, dismiss
- Settings: org profile, members/roles, integrations, billing, AI preferences
- Realtime: task board live updates, brief generation status (queued -> generating -> ready)

## Delivery Phases (as implemented)

- Phase 0 Foundation: repo scaffold, auth, org/membership, Prisma schema, base layout, CI/CD, Sentry/PostHog
- Phase 1 Core CRUD: task board, meeting upload, RLS policies, audit logging, tenant isolation tests
- Phase 2 AI Gateway + Daily Brief: gateway module, prompt templates, daily brief job, fallback logic, credits tracking
- Phase 3 Meeting-to-Action + Auto-Prioritization: transcript extraction pipeline, dedupe, prioritization scoring, auto-assign
- Phase 4 Risk Detection + Realtime: nightly risk job, risk panel UI, realtime wiring
- Phase 5 Billing + Integrations: Stripe checkout/webhooks, credit metering, OAuth integrations
- Phase 6 Hardening & Launch: security review (RLS audit), e2e coverage, enterprise SSO stub, launch checklist (see below)

## Testing

```bash
npm run test         # Vitest unit tests including tenant isolation gate
npm run test:e2e     # Playwright (requires playwright browsers installed)
```

Tenant isolation test must pass before Phase 2 per spec — implemented in `tests/__tests__/tenant-isolation.test.ts`.

## Launch Checklist (Phase 6)

- [ ] Prisma migrations applied to production Postgres, RLS policies applied from `lib/rls.ts`
- [ ] FreeLLMAPI deployed to public URL (VPS/container), not localhost; `FREELLMAPI_BASE_URL` set in Vercel env
- [ ] Env vars set in Vercel encrypted store: `DATABASE_URL`, `AUTH_SECRET`, `FREELLMAPI_API_KEY`, `ENCRYPTION_KEY`, `STRIPE_*`, `RESEND_API_KEY`, `UPSTASH_REDIS_*`, `SENTRY_DSN`, `POSTHOG_KEY`, `INNGEST_*`
- [ ] Stripe webhook endpoint configured to `/api/billing/webhook`
- [ ] Inngest app synced (event key, signing key) — jobs: daily brief 6:30 AM per user TZ cron, transcript processing, risk nightly
- [ ] Sentry PostHog wired, error sampling configured
- [ ] Storage (R2/S3) bucket + CORS configured for transcript uploads
- [ ] Rate limits tested: per-org credits, per-user abuse
- [ ] Security audit: RLS policies verified, secrets rotation, audit log coverage, PII minimization
- [ ] GDPR: data export endpoint, deletion workflow tested
- [ ] e2e tests pass: signup, login, task CRUD, brief generation, cross-org leakage blocked, billing checkout, OAuth connect
- [ ] Realtime: tested live task board updates, brief status streaming
- [ ] Performance: P95 API <400ms excluding AI (<8s), load tested
- [ ] Enterprise SSO stub: Microsoft Entra ID implemented, SAML extensible
- [ ] Docs: `DECISIONS.md` updated, README, security page

## Decisions

See `DECISIONS.md` for production-sensible defaults.

## License

Proprietary - OpsPilot AI.
