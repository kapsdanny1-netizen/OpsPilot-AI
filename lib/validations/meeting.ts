import { z } from "zod";

export const CreateMeetingSchema = z.object({
  title: z.string().min(1).max(500),
  occurredAt: z.string().datetime().or(z.date()),
  transcriptText: z.string().max(200000).optional(),
  transcriptUrl: z.string().url().optional().nullable(),
});

export const ProcessMeetingSchema = z.object({
  transcriptText: z.string().optional(),
});
