import { serve } from "inngest/next";
import { inngest, generateDailyBrief, processMeetingTranscript, detectRisksNightly } from "@/lib/jobs/inngest";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [generateDailyBrief, processMeetingTranscript, detectRisksNightly],
});
