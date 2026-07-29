import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { encryptToken } from "@/lib/encryption";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const integrations = await withRls(orgId, async (tx) => tx.integration.findMany({ where: { organizationId: orgId } }));
    // Don't expose encrypted tokens
    const sanitized = integrations.map((i: any) => ({ ...i, accessTokenEnc: undefined, refreshTokenEnc: undefined, hasToken: !!i.accessTokenEnc }));
    return NextResponse.json({ integrations: sanitized });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;
    const body = await req.json();
    const { provider, accessToken, refreshToken, meta } = body;
    if (!provider || !accessToken) return NextResponse.json({ error: "provider and accessToken required" }, { status: 400 });

    const integration = await withRls(orgId, async (tx) => tx.integration.upsert({
      where: { organizationId_provider: { organizationId: orgId, provider } },
      update: { accessTokenEnc: encryptToken(accessToken), refreshTokenEnc: refreshToken ? encryptToken(refreshToken) : null, status: "connected", meta },
      create: { organizationId: orgId, provider, accessTokenEnc: encryptToken(accessToken), refreshTokenEnc: refreshToken ? encryptToken(refreshToken) : null, meta },
    }));

    await logAudit({ organizationId: orgId, actorId: userId, action: "INTEGRATION_CONNECTED", metadata: { provider } });

    return NextResponse.json({ integration: { ...integration, accessTokenEnc: undefined, refreshTokenEnc: undefined } });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;
    const { searchParams } = new URL(req.url);
    const provider = searchParams.get("provider");
    if (!provider) return NextResponse.json({ error: "provider query required" }, { status: 400 });

    await withRls(orgId, async (tx) => tx.integration.delete({ where: { organizationId_provider: { organizationId: orgId, provider } } }));
    await logAudit({ organizationId: orgId, actorId: userId, action: "INTEGRATION_DISCONNECTED", metadata: { provider } });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
