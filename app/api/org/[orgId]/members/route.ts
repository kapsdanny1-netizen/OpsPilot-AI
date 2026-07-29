import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls, prisma } from "@/lib/prisma";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { sendInviteEmail } from "@/lib/email";

const inviteSchema = z.object({ email: z.string().email(), role: z.enum(["ADMIN","MEMBER"]).optional().default("MEMBER") });
const roleChangeSchema = z.object({ userId: z.string(), role: z.enum(["OWNER","ADMIN","MEMBER"]) });

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const members = await withRls(orgId, async (tx) => tx.membership.findMany({ where: { organizationId: orgId }, include: { user: { select: { id: true, name: true, email: true, image: true } } } }));
    return NextResponse.json({ members });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session, role } = await requireOrgAccess(params.orgId);
    if (role !== "OWNER" && role !== "ADMIN") return NextResponse.json({ error: "Forbidden: requires ADMIN" }, { status: 403 });
    // @ts-ignore
    const actorId = session.user.id as string;
    const body = await req.json();
    const { email, role: newRole } = inviteSchema.parse(body);

    // Check seat limit
    const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { seatLimit: true, name: true, members: false } });
    if (!org) return NextResponse.json({ error: "Org not found" }, { status: 404 });
    const count = await prisma.membership.count({ where: { organizationId: orgId } });
    if (count >= org.seatLimit) return NextResponse.json({ error: "Seat limit reached, upgrade plan" }, { status: 400 });

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Create placeholder user (invited) - they will complete signup via invite? For MVP create user stub
      user = await prisma.user.create({ data: { email, name: email.split("@")[0] } });
    }

    const existing = await prisma.membership.findUnique({ where: { userId_organizationId: { userId: user.id, organizationId: orgId } } });
    if (existing) return NextResponse.json({ error: "User already member" }, { status: 400 });

    const membership = await withRls(orgId, async (tx) => tx.membership.create({ data: { userId: user.id, organizationId: orgId, role: newRole } }));

    await logAudit({ organizationId: orgId, actorId, action: "MEMBER_INVITED", metadata: { invitedEmail: email, role: newRole } });

    // Send email invite
    try {
      await sendInviteEmail({ to: email, orgName: org.name, inviterName: session.user?.name || session.user?.email || undefined, inviteUrl: `${process.env.NEXT_PUBLIC_APP_URL}/login` });
    } catch {}

    return NextResponse.json({ membership }, { status: 201 });
  } catch (e: any) {
    console.error("invite error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session, role } = await requireOrgAccess(params.orgId);
    if (role !== "OWNER") return NextResponse.json({ error: "Only OWNER can change roles" }, { status: 403 });
    // @ts-ignore
    const actorId = session.user.id as string;
    const body = await req.json();
    const { userId, role: newRole } = roleChangeSchema.parse(body);

    const membership = await withRls(orgId, async (tx) => tx.membership.update({ where: { userId_organizationId: { userId, organizationId: orgId } }, data: { role: newRole } }));
    await logAudit({ organizationId: orgId, actorId, action: "MEMBER_ROLE_CHANGED", metadata: { userId, newRole } });
    return NextResponse.json({ membership });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
