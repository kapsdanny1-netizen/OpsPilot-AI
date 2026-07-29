import { prisma } from "./prisma";

// SQL to be applied in migration for RLS defense-in-depth
// This file exports the raw SQL snippets so they can be applied via Prisma migration

export const RLS_POLICIES_SQL = `
-- Enable RLS on tenant tables
ALTER TABLE "Organization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Task" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Meeting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KpiMetric" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DailyBrief" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Integration" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Membership" ENABLE ROW LEVEL SECURITY;

-- Force RLS
ALTER TABLE "Task" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Meeting" FORCE ROW LEVEL SECURITY;
ALTER TABLE "KpiMetric" FORCE ROW LEVEL SECURITY;
ALTER TABLE "DailyBrief" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Integration" FORCE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Membership" FORCE ROW LEVEL SECURITY;

-- Drop existing policies if they exist to allow re-apply
DROP POLICY IF EXISTS org_isolation_task ON "Task";
DROP POLICY IF EXISTS org_isolation_meeting ON "Meeting";
DROP POLICY IF EXISTS org_isolation_kpi ON "KpiMetric";
DROP POLICY IF EXISTS org_isolation_brief ON "DailyBrief";
DROP POLICY IF EXISTS org_isolation_integration ON "Integration";
DROP POLICY IF EXISTS org_isolation_audit ON "AuditLog";
DROP POLICY IF EXISTS org_isolation_membership ON "Membership";
DROP POLICY IF EXISTS org_isolation_organization ON "Organization";

-- Helper: policy uses current_setting(app.current_org_id, true) so it returns null if not set (allows admin bypass)
-- For app-level access, we create permissive policies if current_setting is empty (for migrations, seed etc)
-- but restrictive if set.

CREATE POLICY org_isolation_task ON "Task"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

CREATE POLICY org_isolation_meeting ON "Meeting"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

CREATE POLICY org_isolation_kpi ON "KpiMetric"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

CREATE POLICY org_isolation_brief ON "DailyBrief"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

CREATE POLICY org_isolation_integration ON "Integration"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

CREATE POLICY org_isolation_audit ON "AuditLog"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

CREATE POLICY org_isolation_membership ON "Membership"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR "organizationId" = current_setting('app.current_org_id', true)
  );

-- Organization table: if RLS set, only that org is visible, else all (for admin)
CREATE POLICY org_isolation_organization ON "Organization"
  USING (
    current_setting('app.current_org_id', true) IS NULL
    OR current_setting('app.current_org_id', true) = ''
    OR id = current_setting('app.current_org_id', true)
  );
`;

export async function applyRlsPolicies() {
  // Intended to be run manually or via migration
  await prisma.$executeRawUnsafe(RLS_POLICIES_SQL);
}
