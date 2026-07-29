import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { withRls } from "@/lib/prisma";
import { UpdateTaskSchema } from "@/lib/validations/task";
import { logAudit } from "@/lib/audit";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function GET(req: NextRequest, { params }: { params: { orgId: string; id: string } }) {
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    const task = await withRls(orgId, async (tx) => tx.task.findUnique({ where: { id: params.id }, include: { assignedTo: true, createdBy: true, meeting: true } }));
    if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ task });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { orgId: string; id: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;
    const body = await req.json();
    const parsed = UpdateTaskSchema.parse(body);

    const task = await withRls(orgId, async (tx) => {
      const existing = await tx.task.findUnique({ where: { id: params.id } });
      if (!existing || existing.organizationId !== orgId) throw new Error("Not found");
      return tx.task.update({
        where: { id: params.id },
        data: {
          ...(parsed.title && { title: parsed.title }),
          ...(parsed.description !== undefined && { description: parsed.description }),
          ...(parsed.status && { status: parsed.status }),
          ...(parsed.priority && { priority: parsed.priority }),
          ...(parsed.dueDate !== undefined && { dueDate: parsed.dueDate ? new Date(parsed.dueDate as any) : null }),
          ...(parsed.assignedToId !== undefined && { assignedToId: parsed.assignedToId }),
        },
      });
    });

    await logAudit({ organizationId: orgId, actorId: userId, action: "TASK_UPDATED", metadata: { taskId: task.id, changes: parsed } });
    await publishRealtimeEvent({ orgId, type: "task:updated", payload: task });

    return NextResponse.json({ task });
  } catch (e: any) {
    console.error("task patch error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { orgId: string; id: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;

    await withRls(orgId, async (tx) => {
      const existing = await tx.task.findUnique({ where: { id: params.id } });
      if (!existing || existing.organizationId !== orgId) throw new Error("Not found");
      await tx.task.delete({ where: { id: params.id } });
    });

    await logAudit({ organizationId: orgId, actorId: userId, action: "TASK_DELETED", metadata: { taskId: params.id } });
    await publishRealtimeEvent({ orgId, type: "task:deleted", payload: { id: params.id } });

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
