import { z } from "zod";
import { PROVIDERS } from "@/lib/models/types";
import { QUALITY_REQUIREMENTS, TASK_TYPES } from "@/lib/engine/types";

export const MAX_LINES = 12;

/**
 * One workload line. Shared by three consumers so the shape cannot drift:
 * the form, the localStorage draft, and the LLM intake response (Day 4).
 */
export const workloadLineSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  providerId: z.enum(PROVIDERS),
  modelId: z.string().min(1).max(80),
  requestsPerMonth: z.number().int().min(0).max(1_000_000_000),
  inputTokensPerRequest: z.number().int().min(0).max(2_000_000),
  outputTokensPerRequest: z.number().int().min(0).max(1_000_000),
  taskType: z.enum(TASK_TYPES),
  qualityRequirement: z.enum(QUALITY_REQUIREMENTS),
  cachedPrefixShare: z.number().min(0).max(1),
  batchableShare: z.number().min(0).max(1),
});

export type WorkloadLineInput = z.infer<typeof workloadLineSchema>;

export const STORAGE_KEY = "tokentrim.workload.v1";

export const workloadDraftSchema = z.object({
  version: z.literal(1),
  lines: z.array(workloadLineSchema).min(1).max(MAX_LINES),
});

export type WorkloadDraft = z.infer<typeof workloadDraftSchema>;

/** Parse a stored draft. Returns null on any invalid shape rather than throwing. */
export function parseDraft(raw: string | null): WorkloadLineInput[] | null {
  if (!raw) return null;
  try {
    const parsed = workloadDraftSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.lines : null;
  } catch {
    return null;
  }
}
