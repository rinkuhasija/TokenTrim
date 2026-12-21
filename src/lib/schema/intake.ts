import { z } from "zod";
import { getModel } from "@/lib/models/catalog";
import { PROVIDERS } from "@/lib/models/types";
import { QUALITY_REQUIREMENTS, TASK_TYPES, type WorkloadLine } from "@/lib/engine/types";

/** Hard cap on the plain-English description, checked before any model call. */
export const MAX_INTAKE_CHARS = 2000;

/** Most lines one description may turn into; the form itself allows more. */
export const MAX_INTAKE_LINES = 6;

/**
 * Form fields the AI may have guessed, defaulted or converted instead of
 * reading them from the description. Kept in sync with `WorkloadLine` keys.
 */
export const INTAKE_FIELDS = [
  "label",
  "providerId",
  "modelId",
  "requestsPerMonth",
  "inputTokensPerRequest",
  "outputTokensPerRequest",
  "taskType",
  "qualityRequirement",
  "cachedPrefixShare",
  "batchableShare",
] as const;

export type InferredField = (typeof INTAKE_FIELDS)[number];

export const intakeRequestSchema = z
  .object({
    description: z.string().trim().min(10).max(MAX_INTAKE_CHARS),
  })
  .strict();

export type IntakeRequest = z.infer<typeof intakeRequestSchema>;

/**
 * One workload line as returned by the LLM. Everything is required because
 * the model is called with a strict JSON schema (all keys required, no extras).
 * Business rules the JSON schema cannot express are enforced here:
 *   - the model id must exist in the catalogue;
 *   - the provider must be the one that owns that model;
 *   - every number must be inside the same bounds as the manual form.
 */
export const intakeLineSchema = z
  .object({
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
    inferredFields: z.array(z.enum(INTAKE_FIELDS)).max(INTAKE_FIELDS.length),
  })
  .strict()
  .superRefine((line, ctx) => {
    const model = getModel(line.modelId);
    if (!model) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: `Unknown model id "${line.modelId}"`,
      });
      return;
    }
    if (model.provider !== line.providerId) {
      ctx.addIssue({
        code: "custom",
        path: ["providerId"],
        message: `${model.name} belongs to ${model.provider}, not ${line.providerId}`,
      });
    }
  });

export const intakeResponseSchema = z
  .object({
    lines: z.array(intakeLineSchema).min(1).max(MAX_INTAKE_LINES),
  })
  .strict();

export type IntakeLine = z.infer<typeof intakeLineSchema>;
export type IntakeResponse = z.infer<typeof intakeResponseSchema>;

export type IntakeParseResult =
  | { ok: true; data: IntakeResponse }
  | { ok: false; error: string };

/**
 * Turn raw model text into validated intake lines.
 *
 * Structured Outputs should give us bare JSON, but a fallback wrapper or a
 * stray sentence around the object happens often enough that stripping a
 * fenced block is worth it. Anything that does not validate is rejected —
 * never partially accepted.
 */
export function parseIntakeJson(raw: string): IntakeParseResult {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  if (!text.startsWith("{") || !text.endsWith("}")) {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) {
      return { ok: false, error: "Response did not contain a JSON object" };
    }
    text = text.slice(start, end + 1);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "Response was not valid JSON" };
  }

  const result = intakeResponseSchema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
    const message = issue ? `${path}: ${issue.message}` : "Schema validation failed";
    return { ok: false, error: message };
  }
  return { ok: true, data: result.data };
}

/**
 * Convert a validated intake response into form lines and the per-line set of
 * inferred fields. `nextId` is passed in so the form controls ids (and tests
 * stay deterministic).
 */
export function intakeToWorkload(
  data: IntakeResponse,
  nextId: () => string,
): { lines: WorkloadLine[]; inferredByLine: Record<string, InferredField[]> } {
  const lines: WorkloadLine[] = [];
  const inferredByLine: Record<string, InferredField[]> = {};

  for (const item of data.lines) {
    const id = nextId();
    lines.push({
      id,
      label: item.label,
      providerId: item.providerId,
      modelId: item.modelId,
      requestsPerMonth: item.requestsPerMonth,
      inputTokensPerRequest: item.inputTokensPerRequest,
      outputTokensPerRequest: item.outputTokensPerRequest,
      taskType: item.taskType,
      qualityRequirement: item.qualityRequirement,
      cachedPrefixShare: item.cachedPrefixShare,
      batchableShare: item.batchableShare,
    });
    inferredByLine[id] = [...new Set(item.inferredFields)];
  }

  return { lines, inferredByLine };
}
