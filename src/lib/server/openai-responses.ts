/**
 * Parsing for the OpenAI Responses API payload.
 *
 * Pure so the failure paths (refusal, truncated output, missing usage) are
 * testable without a network call. The route treats every non-`ok` result as
 * "fall back to the manual form".
 */

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
}

export type ResponsesReadResult =
  | { ok: true; text: string; usage: ModelUsage | null }
  | {
      ok: false;
      reason: "refused" | "incomplete" | "empty_output" | "malformed_response";
      /** Tokens still bill even when the output is unusable, so keep them. */
      usage: ModelUsage | null;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readUsage(value: unknown): ModelUsage | null {
  if (!isRecord(value)) return null;
  const input = value.input_tokens;
  const output = value.output_tokens;
  if (typeof input !== "number" || typeof output !== "number") return null;
  if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) return null;
  return { inputTokens: input, outputTokens: output };
}

/**
 * Extract the structured-output text from a Responses API payload.
 *
 * Refusals and incomplete responses are failures even if some text is
 * present, because a half-answer must never be shown as a complete one.
 */
export function readResponsesPayload(payload: unknown): ResponsesReadResult {
  if (!isRecord(payload)) return { ok: false, reason: "malformed_response", usage: null };

  const usage = readUsage(payload.usage);
  const status = payload.status;
  if (status === "incomplete") return { ok: false, reason: "incomplete", usage };

  const output = payload.output;
  if (!Array.isArray(output)) return { ok: false, reason: "malformed_response", usage };

  let refused = false;
  const texts: string[] = [];

  for (const item of output) {
    if (!isRecord(item) || !Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (!isRecord(part)) continue;
      if (part.type === "refusal") refused = true;
      if (part.type === "output_text" && typeof part.text === "string") texts.push(part.text);
    }
  }

  if (refused) return { ok: false, reason: "refused", usage };

  const text = texts.join("").trim();
  if (text.length === 0) {
    return { ok: false, reason: status === "completed" ? "empty_output" : "malformed_response", usage };
  }

  return { ok: true, text, usage };
}
