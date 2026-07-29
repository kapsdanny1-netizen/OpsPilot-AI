export type PromptTemplateId =
  | "daily_brief_v1"
  | "daily_brief_v2"
  | "task_prioritization_v1"
  | "meeting_action_extraction_v1"
  | "meeting_action_extraction_v2"
  | "risk_detection_v1";

export interface PromptTemplate {
  id: PromptTemplateId;
  version: string;
  systemPrompt: string;
  userPromptTemplate: string; // mustache-style {{var}}
  description: string;
  expectedSchema?: string; // zod schema name
}

export const TEMPLATES: Record<PromptTemplateId, PromptTemplate> = {
  daily_brief_v1: {
    id: "daily_brief_v1",
    version: "1.0.0",
    description: "Initial daily brief generator",
    systemPrompt: `You are OpsPilot AI, an operations co-pilot for professional services teams.
You produce a prioritized daily action plan. Be concise, specific, and grounded in the provided data.
Output ONLY valid JSON matching the requested schema. No markdown wrappers.`,
    userPromptTemplate: `
User: {{userName}} ({{userEmail}})
Timezone: {{timezone}}
Date: {{date}}

Calendar (last 48h + today):
{{calendarEvents}}

Open Tasks (priority sorted):
{{openTasks}}

Recent KPI deltas (last 7 days):
{{kpiDeltas}}

Unread high-priority emails (if any):
{{emails}}

Instructions:
- Produce summary 2-3 sentences.
- topPriorities: pick up to 5 tasks from open tasks, with reason why each is top priority today.
- meetingsToday: list today's meetings from calendar, with 1-sentence prep note if relevant.
- risks: detect bottlenecks - BLOCKED tasks past SLA, overdue tasks, overloaded assignee, KPI trending down.
- suggestedFocusBlocks: 2-3 deep work blocks (1-2h each) between meetings.

Return JSON:
{
  "summary": string,
  "topPriorities": [{ "taskId": string, "reason": string }],
  "meetingsToday": [{ "title": string, "time": string, "prepNote": string }],
  "risks": [{ "title": string, "severity": "low"|"medium"|"high", "relatedTaskIds": string[] }],
  "suggestedFocusBlocks": [{ "start": string, "end": string, "reason": string }]
}
`,
    expectedSchema: "DailyBriefOutput",
  },
  daily_brief_v2: {
    id: "daily_brief_v2",
    version: "2.0.0",
    description: "Improved brief with KPI awareness",
    systemPrompt: `You are OpsPilot AI V2. You are an elite operations manager.
You must produce a structured daily brief in JSON. Prioritize tasks that unblock others.
Flag risks with severity and link to task IDs. Do not hallucinate task IDs - only use IDs from the input.
Output JSON only.`,
    userPromptTemplate: `
Context:
User: {{userName}} <{{userEmail}}>
Org: {{orgName}}
Date (ISO): {{date}}
TZ: {{timezone}}

--- Calendar ---
{{calendarEvents}}

--- Tasks (open) JSON ---
{{openTasks}}

--- KPIs JSON ---
{{kpiDeltas}}

--- Emails (high priority) ---
{{emails}}

Goal: Prioritized daily brief as per spec section 5.1.
Return strict JSON matching:
{
  summary: string,
  topPriorities: { taskId, reason }[],
  meetingsToday: { title, time, prepNote? }[],
  risks: { title, severity: "low"|"medium"|"high", relatedTaskIds: string[] }[],
  suggestedFocusBlocks: { start, end, reason }[]
}
`,
    expectedSchema: "DailyBriefOutput",
  },
  task_prioritization_v1: {
    id: "task_prioritization_v1",
    version: "1.0.0",
    description: "Scores task for priority and assignment",
    systemPrompt: `You are task triage AI. Score tasks based on due date proximity, urgency keywords, blocking count, requester role.
Output JSON only: { priority: "LOW"|"MEDIUM"|"HIGH"|"CRITICAL", suggestedAssigneeId: string|null, rationale: string, confidence: number }`,
    userPromptTemplate: `
Task:
Title: {{title}}
Description: {{description}}
Due: {{dueDate}}
Source: {{source}}
RequesterRole: {{requesterRole}}

Team members with current load:
{{teamMembers}}

Existing tasks count by assignee:
{{loadByAssignee}}

Return JSON.
`,
    expectedSchema: "TaskPrioritizationOutput",
  },
  meeting_action_extraction_v1: {
    id: "meeting_action_extraction_v1",
    version: "1.0.0",
    description: "Extract action items from transcript",
    systemPrompt: `You extract action items from meeting transcripts. Each action item must have clear owner if possible.
Output JSON array: [{ title, owner (matched name/email if possible), dueDate (ISO or null), confidence (0-1) }]`,
    userPromptTemplate: `
Meeting Title: {{meetingTitle}}
Date: {{occurredAt}}
Attendees: {{attendees}}

Transcript:
{{transcript}}

Org members (for owner matching):
{{members}}

Instructions:
- Extract only actionable items, not discussion points.
- If owner ambiguous, set owner null but mention suggested person in title.
- confidence <0.6 if vague.
- Return JSON array.
`,
    expectedSchema: "MeetingActions",
  },
  meeting_action_extraction_v2: {
    id: "meeting_action_extraction_v2",
    version: "2.0.0",
    description: "Improved extraction with chunk awareness",
    systemPrompt: `You are a meeting analyst. Extract action items. Be precise. Avoid duplicates. Confidence scoring is required.
Output ONLY JSON array as specified.`,
    userPromptTemplate: `
Meeting: {{meetingTitle}} on {{occurredAt}}
Participants: {{attendees}}
Chunk {{chunkIndex}}/{{totalChunks}}:

Transcript Chunk:
{{transcriptChunk}}

Full member roster for owner mapping:
{{members}}

Return JSON: [{ title, owner, dueDate, confidence }]
`,
    expectedSchema: "MeetingActions",
  },
  risk_detection_v1: {
    id: "risk_detection_v1",
    version: "1.0.0",
    description: "Detects ops risks from tasks + kpis",
    systemPrompt: `You are risk detection AI. Analyze tasks and KPIs and list bottlenecks.
Output JSON: { risks: [{ title, severity, relatedTaskIds, suggestedAction }] }`,
    userPromptTemplate: `
Org: {{orgName}}
Current Date: {{date}}

Tasks (all open + recently blocked):
{{tasksJson}}

KPI Metrics (last 14 days):
{{kpiJson}}

Meetings with unresolved actions >1 week:
{{staleMeetings}}

Return risks JSON.
`,
    expectedSchema: "RisksOutput",
  },
};

export function getTemplate(id: PromptTemplateId): PromptTemplate {
  const t = TEMPLATES[id];
  if (!t) throw new Error(`Template not found: ${id}`);
  return t;
}

export function renderTemplate(template: string, vars: Record<string, any>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    const val = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v, null, 2);
    out = out.replaceAll(`{{${k}}}`, val);
  }
  return out;
}
