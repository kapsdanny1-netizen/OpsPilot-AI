export class PrismaClient {
  constructor() {}
  $extends() { return this; }
  $executeRawUnsafe() { return Promise.resolve(); }
  $transaction(fn: any) { return fn(this); }
  organization = { findUnique: async () => null, update: async () => null };
  user = { findUnique: async () => null };
  task = { findMany: async () => [], findUnique: async () => null, create: async () => ({}), groupBy: async () => [] };
  meeting = { findMany: async () => [], findUnique: async () => null };
  kpiMetric = { findMany: async () => [] };
  dailyBrief = { findUnique: async () => null, upsert: async () => ({}), deleteMany: async () => {} };
  integration = { findMany: async () => [] };
  auditLog = { create: async () => {} };
  membership = { findMany: async () => [], findUnique: async () => null, count: async () => 0 };
}
