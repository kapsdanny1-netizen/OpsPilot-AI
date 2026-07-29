# OpsPilot AI — Phase 6 Hardening & Launch Checklist

Per spec §5.6 and §10 Phase 6, this checklist must be completed before production deploy to Vercel or any external host.

## 1. FreeLLMAPI Public Exposure (Production Blocker)

- [ ] FreeLLMAPI proxy deployed to public VPS/container (same region as DB for latency) — NOT localhost
  - Options: small Fly.io / Render / Railway / EC2 / Hetzner VPS running proxy Docker image
  - Must expose: `/v1/chat/completions`, `/v1/messages`, `/v1/embeddings`, `/v1/responses`
  - Set `FREELLMAPI_BASE_URL` to public URL in Vercel env (e.g., `https://freellmapi.your-domain.com/v1`)
- [ ] Staging tunnel (Cloudflare Tunnel / ngrok) documented as NOT for production (reliability/latency)
- [ ] Verified from Vercel function: `curl $FREELLMAPI_BASE_URL/chat/completions` returns 401 without key, 200 with valid key (test via `/api/health` endpoint which reports base URL)
- [ ] `FREELLMAPI_API_KEY` rotated and stored in Vercel encrypted env, not in repo
- [ ] Fallback provider configured: `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` set as secondary if primary fails (gateway handles fallback)

## 2. Database & RLS

- [ ] Postgres (Neon/Supabase/RDS) provisioned, `DATABASE_URL` set
- [ ] Prisma migrations applied: `prisma migrate deploy`
- [ ] RLS policies applied from `lib/rls.ts` — verify:
  ```sql
  SELECT * FROM pg_policies WHERE tablename IN ('Task','Meeting','DailyBrief');
  ```
  Should list `org_isolation_*` policies
- [ ] Seed data optionally removed for prod, or kept demo org disabled
- [ ] `withRls` transaction wrapper tested in production (set `app.current_org_id`)
- [ ] Cross-org leakage automated test passed in CI (Phase 0 gate) — see `tests/__tests__/tenant-isolation.test.ts`

## 3. Redis / Rate Limiting / Caching

- [ ] Upstash Redis provisioned, `UPSTASH_REDIS_REST_URL` + `TOKEN` set
- [ ] Rate limit tested: per-org (60/min for tasks) and per-user (30/min) — check `lib/rate-limit.ts`
- [ ] AI cache TTL verified: identical prompts return cached result within 5 min window

## 4. Auth & Security

- [ ] `AUTH_SECRET` generated: `openssl rand -base64 32`
- [ ] Google OAuth `AUTH_GOOGLE_ID` + `SECRET` set, redirect URIs whitelisted
- [ ] Microsoft Entra ID `AUTH_MICROSOFT_ENTRA_ID_*` set
- [ ] SAML stub ready for enterprise (document in `/security` page)
- [ ] `ENCRYPTION_KEY` set (32 byte hex): `openssl rand -hex 32`
- [ ] Integration tokens verified encrypted at rest (AES-256-GCM) — check DB `accessTokenEnc` not plaintext
- [ ] Membership + role re-verified on every mutation — manual audit of API routes
- [ ] Audit logging verified: AI-driven mutations log with prompt + model + confidence

## 5. Storage

- [ ] S3/R2 bucket created, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_REGION` set
- [ ] CORS configured for direct uploads if using presigned URLs
- [ ] Transcripts <200k chars stored as text in DB, larger via S3 URL (`transcriptUrl`)

## 6. Billing

- [ ] Stripe products/prices created, `STRIPE_STARTER_PRICE_ID`, `STRIPE_PRO_PRICE_ID` set
- [ ] `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` set
- [ ] Webhook endpoint configured in Stripe dashboard: `https://your-app.vercel.app/api/billing/webhook`
- [ ] Tested checkout session creation and webhook handling (plan update + audit log)
- [ ] Low-balance email alerts at 20%/5% tested (Resend mock -> real)

## 7. Email

- [ ] Resend/Postmark API key set, `EMAIL_FROM` verified domain
- [ ] Digest emails, invites, alerts tested via `/api/cron/daily-brief`

## 8. Observability

- [ ] Sentry DSN set `SENTRY_DSN` + `NEXT_PUBLIC_SENTRY_DSN`, sourcemaps uploaded via `SENTRY_AUTH_TOKEN`
- [ ] PostHog key `NEXT_PUBLIC_POSTHOG_KEY` + `POSTHOG_API_KEY` set, `NEXT_PUBLIC_POSTHOG_HOST`
- [ ] Structured logs via Axiom/Better Stack configured (optional)
- [ ] `/api/health` endpoint returns ok, checks DB/Redis/FreeLLMAPI

## 9. Jobs (Inngest)

- [ ] Inngest `INNGEST_EVENT_KEY` + `INNGEST_SIGNING_KEY` set
- [ ] Inngest app synced: `https://your-app.vercel.app/api/inngest` registered in Inngest dashboard
- [ ] Cron jobs: daily brief 6:30 AM per user local time, risks nightly midnight — via Vercel crons (`vercel.json`) pointing to `/api/cron/*` secured with `CRON_SECRET`
- [ ] Tested `opspilot/generate.daily.brief`, `opspilot/meeting.transcript.process`, `opspilot/detect.risks` events

## 10. Realtime

- [ ] For MVP in-memory hub works for single instance, but for production multi-instance, replace with Supabase Realtime or Pusher/Ably
- [ ] Verify task board live updates when AI or teammate makes changes

## 11. Performance & SLA

- [ ] P95 API <400ms excluding AI endpoints (check Vercel analytics)
- [ ] AI generation <8s end-to-end (stream/poll)
- [ ] 99.5% uptime SLA target for Pro/Enterprise — status page (optional)
- [ ] Load tested: 100 concurrent orgs, 500 tasks each

## 12. Testing Coverage

- [ ] Unit: `npm run test` passes (11 tests including tenant isolation)
- [ ] e2e: `npx playwright test` passes critical flows (landing, pricing, security, login, signup, tenant isolation UI)
- [ ] Contract tests: Zod validation on API routes
- [ ] Manual QA: signup → create/join org → connect integration → sample brief → create task → upload meeting transcript → extract → risk panel → billing → settings

## 13. UI/UX

- [ ] AI-generated content visually distinguished (badge/icon) — implemented via `Badge variant="info"` for AI, `AI 85%` etc.
- [ ] Focus blocks, risk severity colors, priority badges consistent
- [ ] Mobile responsive check

## 14. Legal / Compliance

- [ ] Privacy page, Terms, GDPR export endpoint implemented (mock), deletion workflow
- [ ] SOC2-readiness doc in `/security`
- [ ] Data retention policy documented

## 15. Deploy

- [ ] Vercel project linked to GitHub repo `kapsdanny1-netizen/OpsPilot-AI`, auto-deploy on `main` branch
- [ ] Env vars imported to Vercel via `vercel env` or dashboard (encrypted)
- [ ] `NEXT_PUBLIC_APP_URL` set to production URL
- [ ] Build succeeds: `prisma generate && next build` — no type errors (ignoreBuildErrors false in prod CI, true only for sandbox)
- [ ] Domain + SSL configured, `AUTH_URL` set

## 16. Post-Launch

- [ ] Demo org disabled or guard-rained
- [ ] Onboarding email sequence
- [ ] Monitoring alerts on credit balance exhaustion, RLS violations, AI fallback rate >5%

---

**Sign-off:**

- [ ] Eng lead
- [ ] Security review
- [ ] Product owner
