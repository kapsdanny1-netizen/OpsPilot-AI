import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const sig = req.headers.get("stripe-signature");
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event: any;

    if (webhookSecret && sig) {
      try {
        const stripe = getStripe();
        event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
      } catch (e: any) {
        console.error("Webhook signature verification failed", e);
        return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
      }
    } else {
      // Without secret (dev), parse raw
      event = JSON.parse(body);
    }

    // Handle events
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const orgId = session.metadata?.orgId || session.client_reference_id;
        const plan = session.metadata?.plan;
        if (orgId && plan) {
          await prisma.organization.update({ where: { id: orgId }, data: { plan: plan as any } });
          await logAudit({ organizationId: orgId, action: "BILLING_CHANGED", metadata: { plan, event: "checkout.completed" } });
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        // Could update plan accordingly
        break;
      }
    }

    return NextResponse.json({ received: true });
  } catch (e: any) {
    console.error("webhook error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
