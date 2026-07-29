import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { slugify } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  orgName: z.string().min(1).max(100),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, email, password, orgName } = schema.parse(body);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return NextResponse.json({ error: "Email already exists" }, { status: 400 });

    const passwordHash = await bcrypt.hash(password, 12);
    const slugBase = slugify(orgName);
    let slug = slugBase;
    // ensure uniqueness
    let counter = 1;
    while (await prisma.organization.findUnique({ where: { slug } })) {
      slug = `${slugBase}-${counter++}`;
    }

    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { email, name, passwordHash },
      });
      const org = await tx.organization.create({
        data: {
          name: orgName,
          slug,
          plan: "TRIAL",
        },
      });
      await tx.membership.create({
        data: {
          userId: u.id,
          organizationId: org.id,
          role: "OWNER",
        },
      });
      // Seed sample tasks
      await tx.task.createMany({
        data: [
          { organizationId: org.id, title: "Review Q3 roadmap with team", priority: "HIGH", status: "TODO", createdById: u.id },
          { organizationId: org.id, title: "Fix onboarding flow API blocker", priority: "CRITICAL", status: "BLOCKED", createdById: u.id },
          { organizationId: org.id, title: "Prepare client sync deck for 2PM", priority: "HIGH", status: "TODO", createdById: u.id, dueDate: new Date() },
        ],
      });
      await tx.kpiMetric.createMany({
        data: [
          { organizationId: org.id, name: "Tasks Completed", value: 24, target: 30, unit: "tasks" },
          { organizationId: org.id, name: "Avg Response Time", value: 4.2, target: 3, unit: "hours" },
        ],
      });
      return u;
    });

    return NextResponse.json({ id: user.id, email: user.email });
  } catch (e: any) {
    console.error("signup error", e);
    if (e instanceof z.ZodError) return NextResponse.json({ error: "Invalid input", details: e.errors }, { status: 400 });
    return NextResponse.json({ error: e.message || "Internal error" }, { status: 500 });
  }
}
