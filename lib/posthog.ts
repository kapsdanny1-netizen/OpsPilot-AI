import PostHog from "posthog-node";

let client: PostHog.Client | null = null;

export function getPostHog(): PostHog.Client | null {
  const key = process.env.POSTHOG_API_KEY || process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://app.posthog.com";
  if (!key) return null;
  if (client) return client;
  client = new PostHog.Client(key, { host });
  return client;
}

export function trackEvent(userId: string, event: string, properties?: Record<string, any>) {
  const ph = getPostHog();
  if (!ph) {
    console.log(`[PostHog mock] ${event} for ${userId}`, properties);
    return;
  }
  ph.capture({ distinctId: userId, event, properties });
}
