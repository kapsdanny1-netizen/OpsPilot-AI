import { prisma } from "./prisma";

type AuditAction =
  | "TASK_CREATED"
  | "TASK_UPDATED"
  | "TASK_DELETED"
  | "TASK_AUTO_ASSIGNED"
  | "TASK_AUTO_CREATED_FROM_MEETING"
  | "MEETING_UPLOADED"
  | "MEETING_PROCESSED"
  | "BRIEF_GENERATED"
  | "RISK_DETECTED"
  | "MEMBER_INVITED"
  | "MEMBER_ROLE_CHANGED"
  | "BILLING_CHANGED"
  | "INTEGRATION_CONNECTED"
  | "INTEGRATION_DISCONNECTED"
  | "AI_CALL";

interface LogParams {
  organizationId: string;
  actorId?: string | null;
  action: AuditAction | string;
  metadata?: Record<string, any>;
}

export async function logAudit({ organizationId, actorId = null, action, metadata }: LogParams) {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId,
        actorId: actorId ?? undefined,
        action,
        metadata: metadata ?? undefined,
      },
    });
  } catch (e) {
    console.error("Failed to write audit log", e);
  }
}
