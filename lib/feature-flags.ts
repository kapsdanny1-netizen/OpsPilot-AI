// Feature flags - Phase 6: ship each phase behind flag so partial deployments are safe
// In production use PostHog feature flags, LaunchDarkly, or env-based gating
// For MVP, flags are env-based + plan-based

type Flag = {
  key: string;
  description: string;
  default: boolean;
  allowedPlans?: ("TRIAL" | "STARTER" | "PRO" | "ENTERPRISE")[];
};

export const FLAGS: Record<string, Flag> = {
  daily_brief_v2: { key: "daily_brief_v2", description: "Use daily_brief_v2 template vs v1", default: true },
  meeting_extraction_v2: { key: "meeting_extraction_v2", description: "Use chunked extraction v2", default: true, allowedPlans: ["PRO", "ENTERPRISE"] },
  risk_detection: { key: "risk_detection", description: "Enable risk detection panel and nightly job", default: true },
  realtime_dashboard: { key: "realtime_dashboard", description: "Live updates via realtime", default: true, allowedPlans: ["PRO", "ENTERPRISE"] },
  billing_metered: { key: "billing_metered", description: "Enforce credit metering (disabled for ENTERPRISE)", default: true },
  auto_assign: { key: "auto_assign", description: "Allow auto-assign (org toggle)", default: false },
};

export function isFeatureEnabled(flagKey: string, context?: { plan?: string; orgId?: string }): boolean {
  const flag = FLAGS[flagKey];
  if (!flag) return false;

  // Env override: FEATURE_<KEY>=true/false
  const envKey = `FEATURE_${flagKey.toUpperCase()}`;
  const envVal = process.env[envKey];
  if (envVal !== undefined) return envVal === "true" || envVal === "1";

  // Plan gating
  if (flag.allowedPlans && context?.plan) {
    if (!flag.allowedPlans.includes(context.plan as any) && context.plan !== "ENTERPRISE") {
      // ENTERPRISE gets all flags unless explicitly restricted
      if (flag.allowedPlans.length > 0) return false;
    }
  }

  // PostHog check could be added here async

  return flag.default;
}
