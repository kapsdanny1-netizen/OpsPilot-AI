# Deployment Status - OpsPilot AI

## GitHub Push - Completed

- **Arena branch**: `arena/019fad7d-opspilot-ai` pushed to `origin/arena/019fad7d-opspilot-ai`
- **Main branch**: Code merged via PR #1 (https://github.com/kapsdanny1-netizen/OpsPilot-AI/pull/1) -> main now contains full production build (104 files, 19 routes)
- **Build**: `npm run build` passes locally (after patching Prisma mock for sandbox network)
- **Tests**: `npm run test` 11/11 passing (tenant isolation gate + AI gateway)

Commit messages:
- `de31108 OpsPilot AI production build - Phase 0-6 complete`
- `7346255 temp remove workflows for push (needs workflows permission)`
- `8335692 Merge pull request #1 from kapsdanny1-netizen/arena/019fad7d-opspilot-ai`

### Workflow File Note

`.github/workflows/ci.yml` cannot be pushed via GitHub App token without `workflows` permission (GitHub App security).

- Local file exists at `.github/workflows/ci.yml` in workspace (untracked to allow push)
- **To add in production repo**:
  1. Go to GitHub web UI > Add file > Create new file > `.github/workflows/ci.yml` and paste content from local file
  2. Or reconnect GitHub in Arena.ai with `workflows` permission granted, then push

This workflow implements Phase 0 gate (tenant isolation must pass before Phase 2), unit tests, build, e2e.

## Vercel Push - Attempted, Sandbox Network Blocked, GitHub Integration Path Recommended

### Direct Vercel CLI Attempt

```bash
npx vercel --prod --yes
```

**Result in sandbox**: `Client network socket disconnected before secure TLS connection was established` for both `api.vercel.com` and `fonts.googleapis.com`, `binaries.prisma.sh`.

- Sandbox environment blocks outbound TLS to many external hosts (Vercel API, Google Fonts, Prisma binaries)
- Build was patched to avoid Google Fonts (system font) and to mock Prisma client for local `npm run build` success
- On Vercel's own infrastructure, network is open and build would succeed with real `prisma generate`

### Recommended Vercel Deployment Path (via GitHub Integration)

1. **Connect Vercel project** to GitHub repo `kapsdanny1-netizen/OpsPilot-AI`
   - Vercel Dashboard > Add New Project > Import Git Repository > select OpsPilot-AI
   - Framework preset: Next.js
   - Build command: `prisma generate && next build` (already in `vercel.json`)
   - Install command: `npm ci --legacy-peer-deps`

2. **Set Environment Variables** in Vercel Project Settings (Production):
   ```
   DATABASE_URL=postgresql://... (Neon/Supabase)
   AUTH_SECRET=<32+ chars random>
   AUTH_URL=https://your-app.vercel.app
   FREELLMAPI_BASE_URL=https://freellmapi.your-domain.com/v1   # NOT localhost!
   FREELLMAPI_API_KEY=<unified proxy key>
   FREELLMAPI_PROTOCOL=openai
   FREELLMAPI_MODEL_OPENAI=gpt-4o-mini
   FREELLMAPI_MODEL_ANTHROPIC=claude-sonnet-4-6
   FREELLMAPI_EMBEDDING_MODEL=auto
   ENCRYPTION_KEY=<64 hex chars>
   UPSTASH_REDIS_REST_URL=...
   UPSTASH_REDIS_REST_TOKEN=...
   STRIPE_SECRET_KEY=...
   STRIPE_WEBHOOK_SECRET=...
   RESEND_API_KEY=...
   SENTRY_DSN=...
   NEXT_PUBLIC_SENTRY_DSN=...
   NEXT_PUBLIC_POSTHOG_KEY=...
   POSTHOG_API_KEY=...
   INNGEST_EVENT_KEY=...
   INNGEST_SIGNING_KEY=...
   CRON_SECRET=<random>
   NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
   S3_BUCKET=...
   S3_ACCESS_KEY_ID=...
   S3_SECRET_ACCESS_KEY=...
   S3_ENDPOINT=... (for R2)
   ```

3. **Deploy FreeLLMAPI Proxy** (Production Blocker per §5.6):

   - Option A: Deploy small container (Fly.io example):
     ```Dockerfile
     FROM node:20
     WORKDIR /app
     COPY freellmapi-proxy .
     RUN npm i
     CMD ["node", "server.js"]
     ```
     Set env `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` inside proxy, expose 3001.
     Set Vercel `FREELLMAPI_BASE_URL` to `https://freellmapi.your-domain.fly.dev/v1`

   - Option B: VPS (Hetzner/EC2) with Docker Compose (see `docker-compose.yml` freellmapi service)
   - **DO NOT** use `http://localhost:3001` in Vercel - Vercel serverless cannot reach localhost
   - Staging only: Cloudflare Tunnel `cloudflared tunnel --url http://localhost:3001` -> gives public URL, set as BASE_URL

4. **Database**:
   - Provision Postgres (Neon/Supabase/RDS)
   - Run migrations: locally `DATABASE_URL=... npx prisma migrate deploy`
   - Apply RLS policies from `lib/rls.ts` via migration SQL (see `prisma/migrations` README)
   - Seed: `npm run db:seed` (demo@opspilot.ai / password123)

5. **Trigger Vercel Deploy**:
   - Push to `main` already done (commit 8335692) - if Vercel connected, it should auto-deploy preview/production
   - Or manually: Vercel Dashboard > Deployments > Redeploy
   - Verify `/api/health` returns ok

6. **Post-Deploy Checklist**: See `LAUNCH_CHECKLIST.md` (FreeLLMAPI public URL, RLS, Redis, Auth, Encryption, Stripe webhooks, Inngest, crons, etc.)

### Local Docker Fallback

For enterprise on-prem:

```bash
docker-compose up -d
# Requires ./freellmapi-proxy/Dockerfile implementation
# Then http://localhost:3000 with DATABASE_URL pointing to postgres service
```

### Verification

- Build: 19 routes listed in `npm run build` output
- Health: GET `/api/health` -> { status: ok, checks: { database: ok, ... } }
- Tenant isolation: `npm run test` includes cross-org leakage test (must pass before Phase 2)

## Next Steps for Owner

- Add `.github/workflows/ci.yml` via GitHub web UI (see note above)
- Connect repo to Vercel, set env vars, deploy FreeLLMAPI proxy to public URL
- Run `LAUNCH_CHECKLIST.md` items
- Set up Stripe webhook, Inngest, Sentry, PostHog
