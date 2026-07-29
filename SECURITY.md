# Security Policy - OpsPilot AI

Per spec Sections 3, 7, 11, and 12.

## Multi-Tenancy

- Every DB query filters by `organizationId` at Prisma wrapper layer (`prismaForOrg(orgId)` extension validates cross-org access throws error).
- Postgres RLS as defense-in-depth: policies keyed off `current_setting('app.current_org_id')`, set via `withRls` transaction wrapper `SET LOCAL app.current_org_id`.
- RLS policies applied to: Organization, Task, Meeting, KpiMetric, DailyBrief, Integration, AuditLog, Membership tables.
- Tests: `tests/__tests__/tenant-isolation.test.ts` must pass before Phase 2. CI runs it as Phase 0 gate. Integration test with real Postgres seeds two orgs (demo and acme) and verifies cross-org leakage impossible.

## Auth

- Auth.js v5 with JWT strategy.
- Credentials (bcrypt), Google OAuth, Microsoft Entra ID. SAML-ready for enterprise (add custom provider).
- Membership + role re-verified on every mutation server-side — never UI-only.
- Roles: OWNER > ADMIN > MEMBER. Only OWNER can change roles, ADMIN can invite.
- Session carries userId + activeOrgId + memberships (multi-org support).

## Encryption at Rest

- Integration OAuth tokens encrypted with AES-256-GCM, key from `ENCRYPTION_KEY` env (32 byte hex). Implementation `lib/encryption.ts`: IV 12 bytes random, auth tag 16 bytes, format `iv:tag:ciphertext` base64.
- Passwords: bcrypt hash 12 rounds.

## Audit Logging

- Every AI-driven mutation (task auto-created/assigned, meeting processed, brief generated, risk detected) and every role/billing change logs to `AuditLog` with organizationId, actorId (null for system/AI), action, metadata (prompt + model + confidence + tokens + credits).
- Audit logs tenant-scoped via RLS and filtered by orgId.

## Rate Limiting & Credits

- Per-org: 60 req/min for tasks, etc via Redis (Upstash) `checkRateLimit`. Falls back to in-memory for dev.
- Per-user: 30 req/min abuse prevention.
- AI calls check `Organization.creditBalance` — 1 credit ≈ 1 token, min 10 credits per call. Balance decremented in `recordUsage()` transaction + audit log.
- Low balance triggers in-app banner at <200 and upsell at 20%/5% via email (Resend).

## AI Safety

- All AI calls via single gateway `lib/ai/gateway.ts` — provider swap, cost tracking, prompt versioning centralized. No scattered SDK calls.
- Structured outputs Zod-validated (daily brief, task prioritization, meeting extraction, risks).
- Fallback deterministic brief if AI fails/times out — dashboard never empty.
- AI-generated content visually distinguished in UI: badges `AI`, `AI 85%`, `info` variant for source != MANUAL.
- Every AI output that creates/mutates data logged with source prompt + model + confidence.

## FreeLLMAPI Production Blocker

- Base URL defaults to `http://localhost:3001/v1` for dev.
- Vercel serverless cannot reach localhost — must deploy proxy to public VPS/container before Phase 6 launch. Checklist in `LAUNCH_CHECKLIST.md`.
- Gateway supports provider fallback to secondary `OPENAI_API_KEY` if primary fails. Retries only on 429/5xx.
- Env vars never committed — only `.env.example` placeholder. Real keys in `.env.local` / Vercel encrypted env store.

## Billing

- Stripe checkout/webhooks, seat-based + metered credits.
- Enterprise bypasses metering with negotiated flat caps via `plan=ENTERPRISE` + `enterpriseConfig` JSON.

## Data Protection / GDPR

- Data export endpoint (mock) produces JSON dump of all org data.
- Deletion workflow: soft-delete then hard-delete after grace period, audit logged.
- PII minimization in logs sent to analytics (PostHog/Sentry sampling).
- Integration tokens encrypted, not logged.

## Observability

- Sentry for errors, PostHog for product analytics, structured logs (Axiom/Better Stack future).
- `/api/health` reports DB, Redis, FreeLLMAPI, Stripe, Resend status.

## Reporting Vulnerabilities

- Email security@opspilot.ai (placeholder) with PGP.
- Response SLA 48h, fix SLA per severity.

## Secrets Rotation

- Documented in launch checklist: rotate `AUTH_SECRET`, `ENCRYPTION_KEY`, `FREELLMAPI_API_KEY`, `STRIPE_WEBHOOK_SECRET` annually or on employee offboarding.

## Compliance

- SOC2-ready controls documented in `/security` marketing page.
- RLS audit, audit log retention 7 years for Enterprise (configurable via `enterpriseConfig`).

## Secure Defaults

- `next.config.js` sets `reactStrictMode`, externalizes Prisma/bcrypt.
- `middleware.ts` protects `/dashboard` and org routes.
- All API routes Zod-validated input/output, orgId derived from session + membership check, never trusted from client body.
