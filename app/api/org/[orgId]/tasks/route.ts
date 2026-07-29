import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { prisma, prismaForOrg, withRls } from "@/lib/prisma";
import { CreateTaskSchema } from "@/lib/validations/task";
import { logAudit } from "@/lib/audit";
import { enforceOrgRateLimit } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";
import { generateStructured, TaskPrioritizationSchema } from "@/lib/ai/gateway";

export async function GET(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    await enforceOrgRateLimit(orgId, "tasks:list", 100, 60);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    const assignedToId = searchParams.get("assignedToId");
    const source = searchParams.get("source");
    const search = searchParams.get("search");

    const where: any = { organizationId: orgId };
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assignedToId) where.assignedToId = assignedToId;
    if (source) where.source = source;
    if (search) where.title = { contains: search, mode: "insensitive" };

    const tasks = await withRls(orgId, async (tx) => {
      return tx.task.findMany({
        where,
        include: { assignedTo: { select: { id: true, name: true, email: true, image: true } } },
        orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { createdAt: "desc" }],
        take: 200,
      });
    });

    return NextResponse.json({ tasks });
  } catch (e: any) {
    if (e.message.includes("Unauthorized")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.message.includes("Forbidden")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("tasks list error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { orgId: string } }) {
  try {
    const { orgId, session } = await requireOrgAccess(params.orgId);
    // @ts-ignore
    const userId = session.user.id as string;

    await enforceOrgRateLimit(orgId, "tasks:create", 60, 60);

    const body = await req.json();
    const parsed = CreateTaskSchema.parse(body);

    // AI-based prioritization if not explicitly set via LLM
    let aiData: any = null;
    if (!body.priority || body.priority === "MEDIUM") {
      try {
        // Fetch team load for AI scoring
        const memberships = await prisma.membership.findMany({
          where: { organizationId: orgId },
          include: { user: { select: { id: true, name: true, email: true } } },
        });
        const load = await prisma.task.groupBy({
          by: ["assignedToId"],
          where: { organizationId: orgId, status: { not: "DONE" } },
          _count: true,
        });

        const result = await generateStructured({
          templateId: "task_prioritization_v1",
          variables: {
            title: parsed.title,
            description: parsed.description || "",
            dueDate: parsed.dueDate ? new Date(parsed.dueDate as any).toISOString() : "none",
            source: parsed.source || "MANUAL",
            requesterRole: "MEMBER",
            teamMembers: JSON.stringify(memberships.map((m) => ({ id: m.user.id, name: m.user.name, email: m.user.email }))),
            loadByAssignee: JSON.stringify(load),
          },
          orgId,
          userId,
          schema: TaskPrioritizationSchema,
        });
        aiData = result.data;
      } catch (e) {
        console.warn("AI prioritization failed", e);
      }
    }

    const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { autoAssignEnabled: true } });

    const task = await withRls(orgId, async (tx) => {
      return tx.task.create({
        data: {
          organizationId: orgId,
          title: parsed.title,
          description: parsed.description || null,
          status: parsed.status || "TODO",
          priority: aiData?.priority || parsed.priority || "MEDIUM",
          source: parsed.source || "MANUAL",
          dueDate: parsed.dueDate ? new Date(parsed.dueDate as any) : null,
          assignedToId: (org?.autoAssignEnabled && aiData?.suggestedAssigneeId) ? aiData.suggestedAssigneeId : parsed.assignedToId || null,
          createdById: userId,
          aiConfidence: aiData?.confidence ?? null,
          aiRationale: aiData?.rationale ?? null,
        },
      });
    });

    await logAudit({
      organizationId: orgId,
      actorId: userId,
      action: aiData ? "TASK_AUTO_ASSIGNED" : "TASK_CREATED",
      metadata: { taskId: task.id, aiData },
    });

    await publishRealtimeEvent({ orgId, type: "task:created", payload: task });

    return NextResponse.json({ task }, { status: 201 });
  } catch (e: any) {
    console.error("task create error", e);
    if (e.name === "ZodError") return NextResponse.json({ error: "Invalid input", details: e.errors }, { status: 400 });
    if (e.message.includes("Unauthorized")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.message.includes("Forbidden")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
