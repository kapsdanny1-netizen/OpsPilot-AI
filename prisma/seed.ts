import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding...");

  const passwordHash = await bcrypt.hash("password123", 12);

  // Create demo org
  const org = await prisma.organization.upsert({
    where: { slug: "demo" },
    update: {},
    create: {
      name: "Demo Org",
      slug: "demo",
      plan: "PRO",
      seatLimit: 20,
      creditBalance: 25000,
      autoAssignEnabled: true,
      briefSendTime: "06:30",
    },
  });

  const user = await prisma.user.upsert({
    where: { email: "demo@opspilot.ai" },
    update: {},
    create: {
      email: "demo@opspilot.ai",
      name: "Demo User",
      passwordHash,
    },
  });

  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: user.id, organizationId: org.id } },
    update: { role: "OWNER" },
    create: { userId: user.id, organizationId: org.id, role: "OWNER" },
  });

  // Second org for tenant isolation tests
  const org2 = await prisma.organization.upsert({
    where: { slug: "acme" },
    update: {},
    create: { name: "Acme Corp", slug: "acme", plan: "STARTER" },
  });

  const user2 = await prisma.user.upsert({
    where: { email: "alice@acme.test" },
    update: {},
    create: { email: "alice@acme.test", name: "Alice", passwordHash },
  });

  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: user2.id, organizationId: org2.id } },
    update: {},
    create: { userId: user2.id, organizationId: org2.id, role: "OWNER" },
  });

  // Tasks for demo org
  await prisma.task.deleteMany({ where: { organizationId: org.id } });

  await prisma.task.createMany({
    data: [
      { organizationId: org.id, title: "Fix onboarding flow blocked by API rate limits", description: "Customer reporting 500 errors", priority: "CRITICAL", status: "BLOCKED", createdById: user.id, dueDate: new Date() },
      { organizationId: org.id, title: "Prepare Q3 roadmap deck", priority: "HIGH", status: "TODO", createdById: user.id, dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) },
      { organizationId: org.id, title: "Review marketing site copy", priority: "MEDIUM", status: "IN_PROGRESS", createdById: user.id },
      { organizationId: org.id, title: "Update SOC2 compliance checklist", priority: "HIGH", status: "TODO", createdById: user.id },
      { organizationId: org.id, title: "Investigate KPI drop in response time", priority: "HIGH", status: "TODO", createdById: user.id, dueDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000) },
    ],
  });

  await prisma.task.createMany({
    data: [
      { organizationId: org2.id, title: "Acme secret task - should not leak", priority: "CRITICAL", status: "TODO", createdById: user2.id },
    ],
  });

  await prisma.meeting.upsert({
    where: { id: "seed-meeting-1" },
    update: {},
    create: {
      id: "seed-meeting-1",
      organizationId: org.id,
      title: "Weekly Ops Sync",
      occurredAt: new Date(),
      transcriptText: `Alex: We need to fix the onboarding flow, it's blocked. Jamie can take that? Jamie: Yes, I'll handle it by Friday. Also need to prep Q3 roadmap deck for Monday. Someone: Don't forget SOC2 checklist.`,
    },
  });

  await prisma.kpiMetric.createMany({
    data: [
      { organizationId: org.id, name: "Tasks Completed", value: 24, target: 30, unit: "tasks" },
      { organizationId: org.id, name: "Avg Response Time", value: 4.2, target: 3, unit: "hours" },
      { organizationId: org.id, name: "CSAT", value: 4.6, target: 4.8, unit: "score" },
    ],
  });

  console.log("Seed complete: demo@opspilot.ai / password123, alice@acme.test / password123");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
