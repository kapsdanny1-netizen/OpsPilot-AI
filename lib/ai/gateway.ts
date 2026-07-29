import { z } from "zod";
import { cacheGet, cacheSet } from "../redis";
import { getTemplate, renderTemplate, PromptTemplateId } from "./templates";
import { prisma } from "../prisma";
import { logAudit } from "../audit";

// Zod schemas for structured outputs
export const DailyBriefOutputSchema = z.object({
  summary: z.string().min(10).max(1000),
  topPriorities: z.array(z.object({ taskId: z.string(), reason: z.string() })).max(10),
  meetingsToday: z.array(
    z.object({ title: z.string(), time: z.string(), prepNote: z.string().optional() })
  ),
  risks: z.array(
    z.object({
      title: z.string(),
      severity: z.enum(["low", "medium", "high"]),
      relatedTaskIds: z.array(z.string()),
    })
  ),
  suggestedFocusBlocks: z.array(
    z.object({ start: z.string(), end: z.string(), reason: z.string() })
  ),
});

export const TaskPrioritizationSchema = z.object({
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  suggestedAssigneeId: z.string().nullable(),
  rationale: z.string(),
  confidence: z.number().min(0).max(1),
});

export const MeetingActionsSchema = z.array(
  z.object({
    title: z.string().min(3),
    owner: z.string().nullable(), // name or email or userId
    dueDate: z.string().nullable(), // ISO date
    confidence: z.number().min(0).max(1),
  })
);

export const RisksOutputSchema = z.object({
  risks: z.array(
    z.object({
      title: z.string(),
      severity: z.enum(["low", "medium", "high"]),
      relatedTaskIds: z.array(z.string()),
      suggestedAction: z.string(),
    })
  ),
});

type GenerateParams = {
  templateId: PromptTemplateId;
  variables: Record<string, any>;
  orgId: string;
  userId?: string;
  maxTokens?: number;
  cacheTtlSec?: number; // default 300
};

type GenerateStructuredParams<T extends z.ZodType> = GenerateParams & {
  schema: T;
  schemaName?: string;
};

type AIGenerateResult = {
  content: string;
  modelUsed: string;
  tokensUsed?: number;
  promptTokens?: number;
  completionTokens?: number;
  cached?: boolean;
};

function getConfig() {
  const baseUrl = process.env.FREELLMAPI_BASE_URL || "http://localhost:3001/v1";
  const apiKey = process.env.FREELLMAPI_API_KEY || "placeholder";
  const protocol = (process.env.FREELLMAPI_PROTOCOL || "openai") as "openai" | "anthropic";
  const modelOpenAI = process.env.FREELLMAPI_MODEL_OPENAI || "gpt-4o-mini";
  const modelAnthropic = process.env.FREELLMAPI_MODEL_ANTHROPIC || "claude-sonnet-4-6";
  const embeddingModel = process.env.FREELLMAPI_EMBEDDING_MODEL || "auto";
  return { baseUrl, apiKey, protocol, modelOpenAI, modelAnthropic, embeddingModel };
}

function stableStringify(obj: any): string {
  return JSON.stringify(obj, Object.keys(obj).sort());
}

async function recordUsage(params: {
  orgId: string;
  userId?: string;
  modelUsed: string;
  tokensUsed?: number;
  templateId: string;
  promptVariablesHash?: string;
}) {
  const { orgId, modelUsed, tokensUsed = 0, templateId, userId } = params;
  try {
    // Decrement credit balance - estimated 1 credit per token, or min 10 credits per call
    const creditsToDeduct = Math.max(10, tokensUsed || 50);
    await prisma.organization.update({
      where: { id: orgId },
      data: { creditBalance: { decrement: creditsToDeduct } },
    });
    await logAudit({
      organizationId: orgId,
      actorId: userId ?? null,
      action: "AI_CALL",
      metadata: {
        modelUsed,
        tokensUsed,
        creditsDeducted: creditsToDeduct,
        templateId,
      },
    });
  } catch (e) {
    console.error("recordUsage failed", e);
    // Don't throw - usage tracking shouldn't break main flow
  }
}

async function callWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: any;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (e: any) {
      lastErr = e;
      const status = e.status || e.statusCode;
      // Retry only on 429 or 5xx
      if (status === 429 || (status >= 500 && status < 600)) {
        const delay = Math.pow(2, i) * 500 + Math.random() * 200;
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
}

async function callOpenAIChat(params: {
  systemPrompt: string;
  userPrompt: string;
  model: string;
  maxTokens?: number;
  baseUrl: string;
  apiKey: string;
}): Promise<AIGenerateResult> {
  const url = `${params.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const body = {
    model: params.model,
    messages: [
      { role: "system", content: params.systemPrompt },
      { role: "user", content: params.userPrompt },
    ],
    max_tokens: params.maxTokens ?? 2000,
    temperature: 0.2,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    const err: any = new Error(`OpenAI chat failed ${res.status}: ${text}`);
    err.status = res.status;
    throw err;
  }

  const json = await res.json();
  const content = json.choices?.[0]?.message?.content ?? "";
  return {
    content,
    modelUsed: json.model || params.model,
    tokensUsed: json.usage?.total_tokens,
    promptTokens: json.usage?.prompt_tokens,
    completionTokens: json.usage?.completion_tokens,
  };
}

async function callAnthropicMessages(params: {
  systemPrompt: string;
  userPrompt: string;
  model: string;
  maxTokens?: number;
  baseUrl: string;
  apiKey: string;
}): Promise<AIGenerateResult> {
  const url = `${params.baseUrl.replace(/\/$/, "")}/messages`;
  const body = {
    model: params.model,
    system: params.systemPrompt,
    messages: [{ role: "user", content: params.userPrompt }],
    max_tokens: params.maxTokens ?? 2000,
    temperature: 0.2,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": params.apiKey,
      Authorization: `Bearer ${params.apiKey}`,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    const err: any = new Error(`Anthropic messages failed ${res.status}: ${text}`);
    err.status = res.status;
    throw err;
  }

  const json = await res.json();
  const contentParts = json.content ?? [];
  const content = contentParts.map((c: any) => (c.type === "text" ? c.text : "")).join("") || "";
  return {
    content,
    modelUsed: json.model || params.model,
    tokensUsed: (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0),
    promptTokens: json.usage?.input_tokens,
    completionTokens: json.usage?.output_tokens,
  };
}

async function tryFallbackProvider(params: { systemPrompt: string; userPrompt: string; maxTokens?: number }) {
  // Optional secondary fallback using direct OpenAI/Anthropic keys if configured
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    try {
      // Use OpenAI SDK-style but via fetch to avoid extra dep branching
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: params.systemPrompt },
            { role: "user", content: params.userPrompt },
          ],
          max_tokens: params.maxTokens ?? 2000,
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const j = await res.json();
        return {
          content: j.choices?.[0]?.message?.content ?? "",
          modelUsed: j.model || "gpt-4o-mini-fallback",
          tokensUsed: j.usage?.total_tokens,
        };
      }
    } catch (e) {
      console.warn("Fallback OpenAI failed", e);
    }
  }
  throw new Error("All AI providers failed");
}

export async function generate(params: GenerateParams): Promise<AIGenerateResult> {
  const { templateId, variables, orgId, userId, maxTokens, cacheTtlSec = 300 } = params;
  const config = getConfig();
  const template = getTemplate(templateId);

  const renderedSystem = renderTemplate(template.systemPrompt, variables);
  const renderedUser = renderTemplate(template.userPromptTemplate, variables);

  const cacheKey = `ai:${templateId}:${template.version}:${config.protocol}:${stableStringify(
    variables
  )}`;
  // Check cache
  const cached = await cacheGet<AIGenerateResult>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // Check org credit balance & rate limit (light)
  // Note: we do not block immediately if redis missing; we rely on DB check elsewhere
  try {
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      select: { creditBalance: true },
    });
    if (org && org.creditBalance <= 0) {
      throw new Error("Organization AI credit balance exhausted. Please purchase more credits.");
    }
  } catch (e: any) {
    if (e.message.includes("credit balance")) throw e;
    console.warn("Credit check failed (maybe DB not available)", e);
  }

  let result: AIGenerateResult;
  try {
    result = await callWithRetry(async () => {
      if (config.protocol === "anthropic") {
        return callAnthropicMessages({
          systemPrompt: renderedSystem,
          userPrompt: renderedUser,
          model: config.modelAnthropic,
          maxTokens,
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
        });
      } else {
        return callOpenAIChat({
          systemPrompt: renderedSystem,
          userPrompt: renderedUser,
          model: config.modelOpenAI,
          maxTokens,
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
        });
      }
    });
  } catch (primaryErr) {
    console.error("Primary FreeLLMAPI call failed", primaryErr);
    // Try fallback if configured
    try {
      result = await tryFallbackProvider({
        systemPrompt: renderedSystem,
        userPrompt: renderedUser,
        maxTokens,
      });
    } catch (fallbackErr) {
      console.error("Fallback provider also failed", fallbackErr);
      throw primaryErr;
    }
  }

  // Record usage asynchronously (await for correctness but don't fail main)
  await recordUsage({
    orgId,
    userId,
    modelUsed: result.modelUsed,
    tokensUsed: result.tokensUsed,
    templateId: `${templateId}:${template.version}`,
  });

  // Cache
  await cacheSet(cacheKey, result, cacheTtlSec);

  return result;
}

export async function generateStructured<T extends z.ZodType>(
  params: GenerateStructuredParams<T>
): Promise<{ data: z.infer<T>; raw: AIGenerateResult }> {
  const { schema, ...rest } = params;
  const raw = await generate(rest);

  let content = raw.content.trim();
  // Strip markdown code fences if present
  if (content.startsWith("```")) {
    content = content.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  }

  // Try to extract JSON if wrapped in text
  const jsonMatch = content.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (jsonMatch) {
    content = jsonMatch[0];
  }

  try {
    const parsed = JSON.parse(content);
    const validated = schema.parse(parsed);
    return { data: validated, raw };
  } catch (e) {
    console.error("Structured generation validation failed", e, "raw:", raw.content.slice(0, 1000));
    throw new Error(`AI output validation failed: ${(e as any).message}`);
  }
}

export async function embed(params: { input: string | string[]; orgId: string }): Promise<number[][]> {
  const config = getConfig();
  const url = `${config.baseUrl.replace(/\/$/, "")}/embeddings`;
  const inputs = Array.isArray(params.input) ? params.input : [params.input];

  const body = {
    model: config.embeddingModel || "auto",
    input: inputs,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    // Fallback: if embeddings not supported, return zero vectors for dev (semantic dedupe will fallback to string similarity)
    console.warn(`Embeddings endpoint failed ${res.status}: ${text} - using fallback dummy`);
    return inputs.map(() => Array(1536).fill(0));
  }

  const json = await res.json();
  const embeddings = json.data?.map((d: any) => d.embedding) ?? [];
  // record minimal usage
  await recordUsage({
    orgId: params.orgId,
    modelUsed: json.model || config.embeddingModel,
    tokensUsed: json.usage?.total_tokens ?? inputs.length * 10,
    templateId: "embedding",
  });

  return embeddings;
}

// Helper for semantic dedupe - cosine similarity
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
