import Stripe from "stripe";

let stripeClient: Stripe | null = null;

export function getStripe(): Stripe {
  if (stripeClient) return stripeClient;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY not set");
  stripeClient = new Stripe(key, { apiVersion: "2024-04-10" as any });
  return stripeClient;
}

export const PLAN_PRICE_MAP: Record<string, string | undefined> = {
  STARTER: process.env.STRIPE_STARTER_PRICE_ID,
  PRO: process.env.STRIPE_PRO_PRICE_ID,
};

export const PLAN_DETAILS = {
  TRIAL: { name: "Trial", seats: 5, credits: 1000, price: 0 },
  STARTER: { name: "Starter", seats: 10, credits: 5000, price: 49 },
  PRO: { name: "Pro", seats: 50, credits: 25000, price: 99 },
  ENTERPRISE: { name: "Enterprise", seats: 500, credits: 1000000, price: 299 },
} as const;
