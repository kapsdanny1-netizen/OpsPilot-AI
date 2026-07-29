// Sentry configuration placeholder - wire with @sentry/nextjs in production
// instrumentation.ts will initialize Sentry if SENTRY_DSN is set

export function captureError(error: any, context?: Record<string, any>) {
  console.error("Captured error", error, context);
  if (process.env.SENTRY_DSN) {
    // Dynamic import to avoid bundling if not needed
    import("@sentry/nextjs").then(({ captureException }) => {
      captureException(error, { extra: context });
    }).catch(()=>{});
  }
}
