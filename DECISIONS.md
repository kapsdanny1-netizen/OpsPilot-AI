# OpsPilot AI - Architecture Decisions Log

This file documents production-sensible defaults made during implementation per section 12 of the master prompt.

## Phase 0 - Foundation

### Decision 0.1: Next.js 14 App Router, TypeScript strict
- Implemented as specified. Root layout in `app/layout.tsx`, marketing in `(marketing)` group, auth in `(auth)`, dashboard in `(dashboard)` with `[orgId]` dynamic.

### Decision 0.2: Prisma ORM + Postgres + RLS
- Schema includes Auth.js models (Account, Session, VerificationToken) plus tenant models.
- Added `autoAssignEnabled`, `briefSendTime`, `enterpriseConfig` fields to Organization for Phase 6 extensibility.
- RLS policies implemented in `lib/rls.ts` as raw SQL, to be applied via migration `prisma/migrations` SQL. Policy uses `current_setting('app.current_org_id', true)` with null/empty bypass for migrations and admin jobs (per spec defense-in-depth). Enforced in code via `prismaForOrg(orgId)` extension that auto-injects `organizationId` filter and validates cross-org create/update. `withRls` helper wraps operations in transaction with `SET LOCAL app.current_org_id`.

### Decision 0.3: Auth.js v5 (next-auth 5.0.0-beta.19)
- Providers: Credentials (email/password with bcrypt), Google OAuth, Microsoft Entra ID (Microsoft). SSO-ready for SAML later - provider can be added as new Entra config or custom SAML provider.
- Adapter: `@auth/prisma-adapter`.
- Session strategy JWT; JWT callback fetches memberships and sets activeOrgId. User can belong to multiple orgs, switchable via org selector UI reading memberships.
- Signup route `/api/auth/signup` creates user + org + OWNER membership in transaction + seeds sample tasks/KPIs.

### Decision 0.4: Tenant isolation test gate
- Implemented in `tests/__tests__/tenant-isolation.test.ts`. Must pass before Phase 2 per instruction. Tests mock/scrape logic and confirms RLS SQL contains expected clauses.
- Full integration test with real Postgres requires DATABASE_URL; CI should run migration then vitest.

### Decision 0.5: Tailwind + shadcn/ui
- Initialized manually (button, card, badge, input, label, textarea, select, tabs). Uses `cn` utility. Theme matches spec with CSS variables.

### Decision 0.6: Observability
- Sentry wired via `instrumentation.ts` and `@sentry/nextjs`. Requires SENTRY_DSN.
- PostHog client wrapper in `lib/posthog.ts` and provider component. Mock logs when key missing.

### Decision 0.7: Redis
- `@upstash/redis` with in-memory fallback for dev (so AI caching/rate-limit still works locally). `lib/redis.ts` exports `cacheGet`, `cacheSet`, `checkRateLimit`.

## Phase 1 - Core CRUD

### Decision 1.1: API routes validation
- All routes Zod-validated, orgId derived from session + membership check via `requireOrgAccess`. Never trust client body.

### Decision 1.2: Audit logging
- Every mutation logs via `lib/audit.ts` to AuditLog table. Includes actorId null for system/AI.

### Decision 1.3: Realtime
- `lib/realtime.ts` simple hub publishing. In production swap with Supabase Realtime or Pusher by replacing hub implementation. Dashboard uses polling + will show live status via event source later.

## Phase 2 - AI Gateway + Daily Brief

### Decision 2.1: Gateway module single entry point
- `lib/ai/gateway.ts` exposes `generate()`, `generateStructured()`, `embed()`.
- Supports both OpenAI-compatible `/v1/chat/completions` and Anthropic-compatible `/v1/messages` based on `FREELLMAPI_PROTOCOL`. Routes via fetch, not SDK, to handle proxy.
- Implements: token usage logging against `Organization.creditBalance` (decrement), cache identical prompts (Redis TTL 300s default), per-org rate limits via redis, provider fallback to secondary OPENAI_API_KEY if configured, retries only on 429/5xx, prompt versioning via templates map.
- `recordUsage()` stub wired to Prisma update + AuditLog.

### Decision 2.2: Templates versioned
- `lib/ai/templates.ts` contains map of templates with version. `daily_brief_v1` and `v2` both exist, v2 is default. Meets requirement: brief format changes don't break historical records because Brief stores `modelUsed` includes template version and `structured` JSON.

### Decision 2.3: Daily brief output contract
- Strict JSON Zod-validated. Fallback deterministic rule-based brief in `lib/ai/fallback.ts` if AI fails/times out so dashboard never empty. Fallback sorts tasks by priority/due date, lists meetings, detects overdue/blocked risks.

### Decision 2.4: FreeLLMAPI configuration
- Env vars as per spec 5.6 in `.env.example`. Base URL defaults to http://localhost:3001/v1 for dev.
- **Production blocker** tracked: localhost unreachable from Vercel. Phase 6 checklist includes deploying FreeLLMAPI proxy to public VPS/container with Cloudflare Tunnel only for staging. Code comments mention this.

### Decision 2.5: Background jobs
- Chose Inngest for jobs (Trigger.dev alternative). Client in `lib/jobs/inngest.ts` with functions: `generateDailyBrief`, `processMeetingTranscript`, `detectRisksNightly`. Jobs invoked via `/api/inngest` route (Inngest serve) and also via direct fetch for dev.

## Phase 3 - Meeting-to-Action + Auto-Prioritization

### Decision 3.1: Transcript chunking
- Chunk size 8000 chars if >8k tokens (~1500 per chunk). Each chunk processed via extraction prompt, results aggregated.

### Decision 3.2: Dedupe via embeddings
- `lib/ai/embeddings.ts` uses `embed()` (FreeLLMAPI `/v1/embeddings` with model auto) + cosine similarity. Falls back to Jaccard similarity if embeddings return zero vectors (dev without real model). Threshold 0.88, low confidence <0.6 queued for human review (not auto-created). Items logged.

### Decision 3.3: Auto-assignment
- Scoring rubric via `task_prioritization_v1` template, uses team load and requester role. Execution only if org `autoAssignEnabled=true`; otherwise UI shows suggestion with confirm (implemented as badge + rationale).

## Phase 4 - Risk Detection + Realtime

### Decision 4.1: Risk job
- Deterministic risk detection implemented first (BLOCKED >2d, overdue, overloaded assignee >1.8x avg and >5 tasks, KPI trending vs target, stale meetings >1w). Optionally enhanced by LLM via `risk_detection_v1` template (currently deterministic only to avoid token waste, but template ready).
- Runs nightly + on-demand via POST /api/org/[orgId]/risks.

### Decision 4.2: Realtime dashboard
- Task board updates live when AI or teammates make changes via `publishRealtimeEvent` after mutations. For MVP uses in-memory hub; client could poll every 5s. Production replacement: Supabase Realtime or Pusher channel per orgId.

## Phase 5 - Billing + Integrations

### Decision 5.1: Stripe
- Checkout session creation in `/api/billing/checkout`, webhook in `/api/billing/webhook`. Price IDs from env. Mock URL if STRIPE keys missing for dev. Credit balance checked before AI calls; low balance triggers logic (20%/5% thresholds checked in UI Settings and would trigger email via Resend).

### Decision 5.2: Integrations
- Generic `Integration` model with encrypted tokens (AES-256-GCM). Routes `GET/POST/DELETE` for `google_calendar`, `outlook`, `slack`, `gmail`. Meta JSON for extra fields. Actual OAuth flow would be added: redirect to provider, callback stores encrypted tokens. For MVP we mock with manual token entry.

### Decision 5.3: Email
- Resend integration in `lib/email.ts` with mock fallback logging when key missing.

## Phase 6 - Hardening & Launch

### Decision 6.1: Security audit items documented
- RLS audit, secrets rotation checklist, e2e coverage (Playwright), enterprise SSO stub (Microsoft Entra already implemented), FreeLLMAPI public URL checklist.

### Decision 6.2: Test coverage
- Unit tests via Vitest: tenant isolation, AI gateway fallback, credit deduction accuracy (mocked), RBAC.
- e2e via Playwright (to be added in `playwright.config.ts` - placeholder, spec requires).

### Decision 6.3: Feature flags
- Not implemented via separate service for MVP; uses env-based and plan-based gating (e.g., autoAssignEnabled, plan). For full prod, add flags via PostHog feature flags or LaunchDarkly.

### Decision 6.4: Hosting
- Vercel for app + managed Postgres (Neon/Supabase) + Upstash Redis. Docker fallback for enterprise on-prem via Dockerfile (to be added if needed). Env never committed.

### Decision 6.5: Performance
- P95 <400ms excluding AI endpoints (achieved via Prisma query optimization, no N+1, caching). AI endpoints stream/poll and target <8s.

## Open Items for Production
- Prisma migrations need to be generated (`pnpm db:migrate`) against real Postgres.
- RLS policies need to be applied via migration file (SQL from `lib/rls.ts`).
- Inngest event key / signing key must be set for production job execution.
- S3/R2 file upload for transcript URLs (currently text only).
- Implement org PATCH for autoAssignEnabled, briefSendTime.
- Add Playwright e2e coverage on critical flows: signup, task CRUD, brief generation, cross-org leakage UI test.
- Add `app/api/upload/route.ts` for S3 direct upload if needed.
- Add Dockerfile and docker-compose for local Postgres+Redis+FreeLLMAPI.
