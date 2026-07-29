import { Inngest } from "inngest";
import { prisma } from "../prisma";
import { generate, generateStructured, DailyBriefOutputSchema, MeetingActionsSchema, RisksOutputSchema } from "../ai/gateway";
import { deterministicDailyBrief } from "../ai/fallback";
import { findSimilarTasks } from "../ai/embeddings";
import { logAudit } from "../audit";

export const inngest = new Inngest({ id: "opspilot-ai" });

// Inngest functions - these are called via /api/inngest route (to be created)

export const generateDailyBrief = inngest.createFunction(
  { id: "generate-daily-brief", retries: 2 },
  { event: "opspilot/generate.daily.brief" },
  async ({ event, step }) => {
    const { orgId, userId, date } = event.data as { orgId: string; userId: string; date: string };

    const org = await step.run("fetch-org-and-user", async () => {
      const o = await prisma.organization.findUnique({ where: { id: orgId } });
      const u = await prisma.user.findUnique({ where: { id: userId } });
      return { org: o, user: u };
    });

    if (!org.org || !org.user) throw new Error("Org or user not found");

    const tasks = await step.run("fetch-tasks", async () => {
      return prisma.task.findMany({
        where: { organizationId: orgId, status: { not: "DONE" } },
        orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
        take: 50,
      });
    });

    const meetingsToday = await step.run("fetch-meetings", async () => {
      const today = new Date(date);
      const start = new Date(today.setHours(0, 0, 0, 0));
      const end = new Date(today.setHours(23, 59, 59, 999));
      return prisma.meeting.findMany({
        where: { organizationId: orgId, occurredAt: { gte: start, lte: end } },
      });
    });

    const kpis = await step.run("fetch-kpis", async () => {
      return prisma.kpiMetric.findMany({
        where: { organizationId: orgId },
        orderBy: { recordedAt: "desc" },
        take: 20,
      });
    });

    // Try AI generation, fallback to deterministic
    let briefData: any;
    let modelUsed = "deterministic-fallback";
    let tokensUsed = 0;

    try {
      const result = await step.run("ai-generate-brief", async () => {
        return generateStructured({
          templateId: "daily_brief_v2",
          variables: {
            userName: org.user?.name || org.user?.email || "User",
            userEmail: org.user?.email,
            orgName: org.org?.name,
            date,
            timezone: "UTC",
            calendarEvents: JSON.stringify(meetingsToday.map((m) => ({ title: m.title, time: m.occurredAt.toISOString() }))),
            openTasks: JSON.stringify(tasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate, status: t.status }))),
            kpiDeltas: JSON.stringify(kpis),
            emails: "[]",
          },
          orgId,
          userId,
          schema: DailyBriefOutputSchema,
        });
      });
      briefData = result.data;
      modelUsed = result.raw.modelUsed;
      tokensUsed = result.raw.tokensUsed ?? 0;
    } catch (e) {
      console.warn("AI brief generation failed, using fallback", e);
      briefData = deterministicDailyBrief({
        tasks: tasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate, status: t.status })),
        meetingsToday: meetingsToday.map((m) => ({ title: m.title, time: m.occurredAt.toISOString() })),
        date,
        userName: org.user?.name || undefined,
      });
      modelUsed = "deterministic-fallback-v1";
    }

    const content = `# Daily Brief for ${date}\n\n${briefData.summary}\n\n## Top Priorities\n${briefData.topPriorities
      .map((p: any) => `- ${p.taskId}: ${p.reason}`)
      .join("\n")}\n\n## Meetings Today\n${briefData.meetingsToday
      .map((m: any) => `- ${m.time} ${m.title}${m.prepNote ? ` - ${m.prepNote}` : ""}`)
      .join("\n")}`;

    await step.run("save-brief", async () => {
      const briefDate = new Date(date);
      // Ensure date-only uniqueness via $transaction
      await prisma.dailyBrief.upsert({
        where: {
          organizationId_userId_date: {
            organizationId: orgId,
            userId,
            date: briefDate,
          },
        },
        update: {
          content,
          structured: briefData,
          risks: briefData.risks,
          modelUsed,
          tokensUsed,
        },
        create: {
          organizationId: orgId,
          userId,
          date: briefDate,
          content,
          structured: briefData,
          risks: briefData.risks,
          modelUsed,
          tokensUsed,
        },
      });

      await logAudit({ organizationId: orgId, actorId: userId, action: "BRIEF_GENERATED", metadata: { date, modelUsed, tokensUsed } });
    });

    return { success: true, brief: briefData };
  }
);

export const processMeetingTranscript = inngest.createFunction(
  { id: "process-meeting-transcript", retries: 1 },
  { event: "opspilot/meeting.transcript.process" },
  async ({ event, step }) => {
    const { meetingId, orgId } = event.data as { meetingId: string; orgId: string };

    const meeting = await step.run("fetch-meeting", async () => {
      return prisma.meeting.findUnique({ where: { id: meetingId } });
    });
    if (!meeting || !meeting.transcriptText) throw new Error("Meeting or transcript not found");

    const members = await step.run("fetch-members", async () => {
      const membs = await prisma.membership.findMany({
        where: { organizationId: orgId },
        include: { user: true },
      });
      return membs.map((m) => ({ id: m.userId, name: m.user.name, email: m.user.email }));
    });

    const existingTasks = await step.run("fetch-existing-tasks", async () => {
      return prisma.task.findMany({ where: { organizationId: orgId, status: { not: "DONE" } }, select: { id: true, title: true, description: true } });
    });

    // Chunk transcript if > 8k tokens approx 6000 chars ~ 1500 tokens? Use 8000 char chunks
    const chunkSize = 8000;
    const transcript = meeting.transcriptText;
    const chunks: string[] = [];
    for (let i = 0; i < transcript.length; i += chunkSize) {
      chunks.push(transcript.slice(i, i + chunkSize));
    }

    const allActions: { title: string; owner: string | null; dueDate: string | null; confidence: number }[] = [];

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunk = chunks[idx];
      try {
        const result = await step.run(`extract-chunk-${idx}`, async () => {
          return generateStructured({
            templateId: chunks.length > 1 ? "meeting_action_extraction_v2" : "meeting_action_extraction_v1",
            variables: {
              meetingTitle: meeting.title,
              occurredAt: meeting.occurredAt.toISOString(),
              attendees: members.map((m) => `${m.name} <${m.email}>`).join(", "),
              transcript: chunk,
              transcriptChunk: chunk,
              chunkIndex: idx + 1,
              totalChunks: chunks.length,
              members: JSON.stringify(members),
            },
            orgId,
            schema: MeetingActionsSchema,
            maxTokens: 1500,
          });
        });
        allActions.push(...result.data);
      } catch (e) {
        console.warn(`Failed to extract chunk ${idx}`, e);
      }
    }

    // Dedupe
    const createdTasks: string[] = [];
    const lowConfidence: typeof allActions = [];

    for (const action of allActions) {
      if (action.confidence < 0.6) {
        lowConfidence.push(action);
        continue;
      }
      // Check similarity
      const { isDuplicate } = await findSimilarTasks({
        candidateTitle: action.title,
        existingTasks,
        orgId,
        threshold: 0.88,
      });
      if (isDuplicate) continue;

      // Resolve owner
      let assignedToId: string | undefined;
      if (action.owner) {
        const matched = members.find(
          (m) =>
            m.email.toLowerCase() === action.owner!.toLowerCase() ||
            m.name?.toLowerCase().includes(action.owner!.toLowerCase()) ||
            action.owner!.toLowerCase().includes((m.name || "").toLowerCase())
        );
        if (matched) assignedToId = matched.id;
      }

      const task = await prisma.task.create({
        data: {
          organizationId: orgId,
          title: action.title.slice(0, 500),
          description: `Auto-extracted from meeting "${meeting.title}" on ${meeting.occurredAt.toISOString()}`,
          source: "MEETING",
          meetingId,
          assignedToId,
          aiConfidence: action.confidence,
          dueDate: action.dueDate ? new Date(action.dueDate) : undefined,
          status: "TODO",
          priority: "MEDIUM",
        },
      });
      createdTasks.push(task.id);
    }

    await step.run("mark-processed", async () => {
      await prisma.meeting.update({
        where: { id: meetingId },
        data: { processedAt: new Date(), summary: `Extracted ${createdTasks.length} tasks, ${lowConfidence.length} needs review` },
      });
      await logAudit({
        organizationId: orgId,
        action: "MEETING_PROCESSED",
        metadata: { meetingId, createdTasks, lowConfidenceCount: lowConfidence.length },
      });
    });

    return { createdTasks, lowConfidence };
  }
);

export const detectRisksNightly = inngest.createFunction(
  { id: "detect-risks-nightly", retries: 1 },
  { event: "opspilot/detect.risks" },
  async ({ event, step }) => {
    const { orgId } = event.data as { orgId: string };

    const tasks = await step.run("fetch-tasks", async () => {
      return prisma.task.findMany({ where: { organizationId: orgId, status: { not: "DONE" } } });
    });

    const kpis = await step.run("fetch-kpis", async () => {
      return prisma.kpiMetric.findMany({ where: { organizationId: orgId }, orderBy: { recordedAt: "desc" }, take: 50 });
    });

    const staleMeetings = await step.run("fetch-stale-meetings", async () => {
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      return prisma.meeting.findMany({
        where: {
          organizationId: orgId,
          occurredAt: { lt: oneWeekAgo },
          processedAt: null,
        },
      });
    });

    // Use deterministic logic + optional AI
    const risks: { title: string; severity: "low" | "medium" | "high"; relatedTaskIds: string[]; suggestedAction: string }[] = [];

    // Tasks stuck BLOCKED > 2 days
    const blockedThreshold = Date.now() - 2 * 24 * 60 * 60 * 1000;
    const stuckBlocked = tasks.filter((t) => t.status === "BLOCKED" && new Date(t.updatedAt).getTime() < blockedThreshold);
    if (stuckBlocked.length > 0) {
      risks.push({
        title: `${stuckBlocked.length} tasks stuck in BLOCKED >2 days`,
        severity: stuckBlocked.length > 3 ? "high" : "medium",
        relatedTaskIds: stuckBlocked.map((t) => t.id),
        suggestedAction: "Review blockers and reassign or escalate",
      });
    }

    // Overdue
    const overdue = tasks.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < Date.now());
    if (overdue.length > 0) {
      risks.push({
        title: `${overdue.length} overdue tasks`,
        severity: overdue.length > 5 ? "high" : overdue.length > 2 ? "medium" : "low",
        relatedTaskIds: overdue.map((t) => t.id),
        suggestedAction: "Reschedule or reprioritize overdue items",
      });
    }

    // Overloaded assignees
    const loadMap = new Map<string, number>();
    tasks.forEach((t) => {
      if (t.assignedToId) loadMap.set(t.assignedToId, (loadMap.get(t.assignedToId) || 0) + 1);
    });
    const avgLoad = loadMap.size ? Array.from(loadMap.values()).reduce((a, b) => a + b, 0) / loadMap.size : 0;
    for (const [assignee, count] of loadMap.entries()) {
      if (count > avgLoad * 1.8 && count > 5) {
        const related = tasks.filter((t) => t.assignedToId === assignee).map((t) => t.id);
        risks.push({
          title: `Team member overloaded: ${count} tasks (avg ${avgLoad.toFixed(1)})`,
          severity: count > avgLoad * 2.5 ? "high" : "medium",
          relatedTaskIds: related.slice(0, 5),
          suggestedAction: `Redistribute tasks from user ${assignee}`,
        });
      }
    }

    // KPI trending against target
    const grouped = new Map<string, typeof kpis>();
    kpis.forEach((k) => {
      if (!grouped.has(k.name)) grouped.set(k.name, []);
      grouped.get(k.name)!.push(k);
    });
    for (const [name, metrics] of grouped.entries()) {
      if (metrics.length < 2) continue;
      const latest = metrics[0];
      if (latest.target != null) {
        const diff = (latest.value - latest.target) / latest.target;
        if (diff < -0.15) {
          risks.push({
            title: `KPI "${name}" ${((diff * 100).toFixed(1))}% below target`,
            severity: diff < -0.3 ? "high" : "medium",
            relatedTaskIds: [],
            suggestedAction: `Investigate KPI "${name}" - current ${latest.value}, target ${latest.target}`,
          });
        }
      }
    }

    // Stale meetings
    if (staleMeetings.length > 0) {
      risks.push({
        title: `${staleMeetings.length} meetings with unresolved action items >1 week`,
        severity: "low",
        relatedTaskIds: [],
        suggestedAction: "Process meeting transcripts and close action items",
      });
    }

    // Optionally enhance with AI if many risks
    if (risks.length > 0) {
      await step.run("log-risks", async () => {
        await logAudit({
          organizationId: orgId,
          action: "RISK_DETECTED",
          metadata: { risksCount: risks.length, risks },
        });
      });
    }

    return { risks };
  }
);
