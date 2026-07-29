import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { getStripe, PLAN_PRICE_MAP } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const schema = z.object({ plan: z.enum(["STARTER","PRO","ENTERPRISE"]), seats: z.number().min(1).optional() });

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { plan, seats } = schema.parse(body);
    // orgId is in body or query? Use search param
    const orgId = (body.orgId as string) || req.nextUrl.searchParams.get("orgId");
    if (!orgId) return NextResponse.json({ error: "orgId required" }, { status: 400 });

    const { orgId: verifiedOrgId } = await requireOrgAccess(orgId);

    const org = await prisma.organization.findUnique({ where: { id: verifiedOrgId } });
    if (!org) return NextResponse.json({ error: "Org not found" }, { status: 404 });

    const stripe = getStripe();
    const priceId = PLAN_PRICE_MAP[plan];
    if (!priceId && plan !== "ENTERPRISE") return NextResponse.json({ error: "Price not configured for plan" }, { status: 400 });

    // For demo, if STRIPE keys not set, return mock URL
    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json({ url: `${process.env.NEXT_PUBLIC_APP_URL}/${org.slug}/settings?billing=mock`, mock: true });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: priceId ? [{ price: priceId, quantity: seats || 1 }] : [],
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/${org.slug}/settings?billing=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/${org.slug}/settings?billing=cancel`,
      client_reference_id: verifiedOrgId,
      metadata: { orgId: verifiedOrgId, plan },
    });

    return NextResponse.json({ url: session.url });
  } catch (e: any) {
    console.error("checkout error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
