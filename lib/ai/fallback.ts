import { z } from "zod";

export const DailyBriefOutputSchema = z.object({
  summary: z.string(),
  topPriorities: z.array(z.object({ taskId: z.string(), reason: z.string() })),
  meetingsToday: z.array(z.object({ title: z.string(), time: z.string(), prepNote: z.string().optional() })),
  risks: z.array(
    z.object({
      title: z.string(),
      severity: z.enum(["low", "medium", "high"]),
      relatedTaskIds: z.array(z.string()),
    })
  ),
  suggestedFocusBlocks: z.array(z.object({ start: z.string(), end: z.string(), reason: z.string() })),
});

type TaskLike = { id: string; title: string; priority: string; dueDate?: Date | string | null; status: string };

export function deterministicDailyBrief(params: {
  tasks: TaskLike[];
  meetingsToday: { title: string; time: string }[];
  kpis?: any[];
  date: string;
  userName?: string;
}): z.infer<typeof DailyBriefOutputSchema> {
  const { tasks, meetingsToday } = params;

  // Sort tasks by priority and due date
  const priorityOrder: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const sorted = [...tasks].sort((a, b) => {
    const pa = priorityOrder[a.priority] ?? 2;
    const pb = priorityOrder[b.priority] ?? 2;
    if (pa !== pb) return pa - pb;
    const da = a.dueDate ? new Date(a.dueDate as any).getTime() : Infinity;
    const db = b.dueDate ? new Date(b.dueDate as any).getTime() : Infinity;
    return da - db;
  });

  const topPriorities = sorted.slice(0, 5).map((t) => ({
    taskId: t.id,
    reason: `Priority ${t.priority}${t.dueDate ? `, due ${new Date(t.dueDate as any).toLocaleDateString()}` : ""}.`,
  }));

  // Simple risk detection
  const now = Date.now();
  const risks: z.infer<typeof DailyBriefOutputSchema>["risks"] = [];

  const overdue = tasks.filter((t) => t.dueDate && new Date(t.dueDate as any).getTime() < now && t.status !== "DONE");
  if (overdue.length > 0) {
    risks.push({
      title: `${overdue.length} overdue task(s) need attention`,
      severity: overdue.length > 3 ? "high" : "medium",
      relatedTaskIds: overdue.slice(0, 5).map((t) => t.id),
    });
  }

  const blocked = tasks.filter((t) => t.status === "BLOCKED");
  if (blocked.length > 0) {
    risks.push({
      title: `${blocked.length} blocked task(s) may cause delays`,
      severity: blocked.length > 2 ? "high" : "low",
      relatedTaskIds: blocked.slice(0, 5).map((t) => t.id),
    });
  }

  const summary = `You have ${tasks.length} open tasks and ${meetingsToday.length} meetings today. Top focus: ${topPriorities
    .map((p) => {
      const task = tasks.find((t) => t.id === p.taskId);
      return task?.title ?? p.taskId;
    })
    .slice(0, 2)
    .join(", ")}${topPriorities.length > 2 ? " and more" : ""}. ${risks.length ? `${risks.length} risk(s) flagged.` : ""}`;

  // Simple focus blocks - assume 9am-5pm, gaps between meetings (naive)
  const suggestedFocusBlocks = [
    { start: "09:00", end: "10:30", reason: "Deep work before meetings start" },
    { start: "14:00", end: "15:30", reason: "Follow-up and execution block" },
  ];

  return {
    summary: summary.slice(0, 500),
    topPriorities,
    meetingsToday: meetingsToday.map((m) => ({ ...m, prepNote: "Review related tasks beforehand." })),
    risks,
    suggestedFocusBlocks,
  };
}
