import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// Organization-scoped client that enforces filtering by organizationId
// Use this for all tenant-scoped operations

type OrgScopedModels = "task" | "meeting" | "kpiMetric" | "dailyBrief" | "integration" | "auditLog" | "membership";

const TENANT_MODELS: OrgScopedModels[] = [
  "task",
  "meeting",
  "kpiMetric",
  "dailyBrief",
  "integration",
  "auditLog",
  "membership",
];

export function prismaForOrg(orgId: string) {
  if (!orgId) throw new Error("organizationId is required for tenant-scoped queries");

  // Extend client with automatic organizationId injection
  const extended = prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query, model }) {
          const m = model?.toLowerCase() as OrgScopedModels;
          if (TENANT_MODELS.includes(m)) {
            const tenantModelsLower = TENANT_MODELS as string[];
            if (tenantModelsLower.includes(m)) {
              // For find, update, delete operations we inject where: organizationId
              if (args && typeof args === "object") {
                // @ts-ignore - dynamic injection
                if ("where" in args) {
                  const where = (args as any).where;
                  if (where && !where.organizationId) {
                    (args as any).where = {
                      ...where,
                      organizationId: orgId,
                    };
                  }
                  // Handle compound filters: ensure orgId present
                  if (where && where.organizationId && where.organizationId !== orgId) {
                    throw new Error(`Cross-org access denied: attempted ${model} with org ${where.organizationId} while scoped to ${orgId}`);
                  }
                } else if ("data" in args) {
                  // create operations: auto inject orgId
                  const data = (args as any).data;
                  if (Array.isArray(data)) {
                    // createMany
                    (args as any).data = data.map((d: any) => ({
                      ...d,
                      organizationId: d.organizationId || orgId,
                    }));
                    // Validate
                    for (const d of (args as any).data) {
                      if (d.organizationId !== orgId) throw new Error("Cross-org create denied");
                    }
                  } else if (data && typeof data === "object") {
                    if (!data.organizationId) {
                      (args as any).data = { ...data, organizationId: orgId };
                    } else if (data.organizationId !== orgId) {
                      throw new Error("Cross-org create denied");
                    }
                  }
                }
                // For create: data already handled; ensure orgId in args
                if (!("where" in args) && (args as any).data == null) {
                  // Some operations like findMany with no where should still filter
                  if (["findMany", "findFirst", "findUnique", "count", "aggregate", "groupBy"].includes((args as any).__prisma_op ?? "")) {
                    // fallback - will be handled by $allModels? Actually we already handle where
                  }
                }
              }
            }
          }
          return query(args);
        },
      },
      task: {
        async findMany({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findFirst({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findUnique({ args, query }) {
          // findUnique can't filter by orgId if id unique globally - enforce after fetch check
          const result = await query(args);
          if (result && (result as any).organizationId !== orgId) {
            throw new Error("Cross-org access denied: Task");
          }
          return result;
        },
        async count({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
      },
      meeting: {
        async findMany({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findFirst({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findUnique({ args, query }) {
          const result = await query(args);
          if (result && (result as any).organizationId !== orgId) throw new Error("Cross-org access denied: Meeting");
          return result;
        },
        async count({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
      },
      dailyBrief: {
        async findMany({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findFirst({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findUnique({ args, query }) {
          const result = await query(args);
          if (result && (result as any).organizationId !== orgId) throw new Error("Cross-org access denied: DailyBrief");
          return result;
        },
      },
      kpiMetric: {
        async findMany({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
      },
      integration: {
        async findMany({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
        async findUnique({ args, query }) {
          const result = await query(args);
          if (result && (result as any).organizationId !== orgId) throw new Error("Cross-org access denied: Integration");
          return result;
        },
      },
      auditLog: {
        async findMany({ args, query }) {
          (args as any).where = { ...(args as any).where, organizationId: orgId };
          return query(args);
        },
      },
    },
  });

  return extended as unknown as PrismaClient;
}

// Helper to set Postgres RLS context
export async function setRlsContext(orgId: string) {
  // This sets the org id for RLS policies that read current_setting('app.current_org_id')
  // Works for both transaction and direct query
  try {
    await prisma.$executeRawUnsafe(`SET LOCAL "app.current_org_id" = '${orgId.replace(/'/g, "''")}'`);
  } catch (e) {
    // SET LOCAL only works inside transaction; for non-transactional fallback, use SET (session)
    // but we prefer transaction usage
    console.warn("RLS context set failed, maybe outside transaction", e);
  }
}

export async function withRls<T>(orgId: string, fn: (tx: PrismaClient) => Promise<T>): Promise<T> {
  // Execute fn inside a transaction with RLS set
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL "app.current_org_id" = '${orgId.replace(/'/g, "''")}'`);
    return fn(tx as unknown as PrismaClient);
  });
}
