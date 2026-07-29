import { z } from "zod";

export const TaskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "BLOCKED", "DONE"]);
export const PrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export const TaskSourceSchema = z.enum(["MANUAL", "MEETING", "EMAIL", "AI_GENERATED"]);

export const CreateTaskSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().max(5000).optional().nullable(),
  status: TaskStatusSchema.optional().default("TODO"),
  priority: PrioritySchema.optional().default("MEDIUM"),
  source: TaskSourceSchema.optional().default("MANUAL"),
  dueDate: z.string().datetime().optional().nullable().or(z.date().optional().nullable()),
  assignedToId: z.string().optional().nullable(),
});

export const UpdateTaskSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().max(5000).optional().nullable(),
  status: TaskStatusSchema.optional(),
  priority: PrioritySchema.optional(),
  dueDate: z.string().datetime().optional().nullable().or(z.date().optional().nullable()),
  assignedToId: z.string().optional().nullable(),
});

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;
export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>;
