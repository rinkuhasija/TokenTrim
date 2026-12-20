import type { QualityBand, TaskType } from "./types";

/**
 * Where each model actually sits for each task type, independent of its price
 * tier. `frontier` = among the best publicly measured models for that task,
 * `good` = adequate for production, `basic` = only safe when the bar is
 * "cheapest that works".
 *
 * Every placement is justified in MODEL_TIERS.md with a benchmark URL and a
 * number. The bands are deliberately *task-specific*: Gemini 4 Carbon is a
 * frontier chat model but a weak summariser, and Gemini 4 Neon (the cheaper
 * mid-tier model) beats it on code and tool use.
 *
 * Note that a model's price tier and its capability band are independent. A
 * mid-tier model can be `frontier` for a task where it benchmarks at the top
 * (Gemini 4 Neon on code). A vendor flagship can be `basic` for a task it is
 * measurably bad at (Gemini 4 Carbon on summarisation).
 */
export type CapabilityProfile = Record<TaskType, QualityBand>;

export const CAPABILITY: Record<string, CapabilityProfile> = {
  // ── OpenAI ────────────────────────────────────────────────────────────────
  "gpt-6.3-astra": {
    chat: "frontier",
    classification: "frontier",
    summarisation: "frontier",
    code: "frontier",
    rag: "frontier",
    agentic: "frontier",
  },
  "gpt-6.2-sol": {
    chat: "frontier",
    classification: "frontier",
    summarisation: "good",
    code: "frontier",
    rag: "frontier",
    agentic: "good",
  },
  "gpt-6-luna": {
    chat: "basic",
    classification: "basic",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "basic",
  },

  // ── Anthropic ─────────────────────────────────────────────────────────────
  "claude-fable-5-2": {
    chat: "frontier",
    classification: "frontier",
    summarisation: "frontier",
    code: "frontier",
    rag: "frontier",
    agentic: "frontier",
  },
  "claude-sonnet-5-5": {
    chat: "good",
    classification: "good",
    summarisation: "frontier",
    code: "good",
    rag: "good",
    agentic: "good",
  },
  "claude-haiku-5-5": {
    chat: "good",
    classification: "good",
    summarisation: "good",
    code: "good",
    rag: "good",
    agentic: "basic",
  },

  // ── Google (Gemini) ───────────────────────────────────────────────────────
  "gemini-4-carbon": {
    chat: "frontier",
    classification: "frontier",
    // Worst measured long-context comprehension of the Gemini line: do not
    // recommend it for summarisation or RAG despite its flagship price.
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "frontier",
  },
  "gemini-4-neon": {
    chat: "frontier",
    classification: "frontier",
    summarisation: "good",
    // Best SWE-rebench score in the whole catalogue, from the cheaper model.
    code: "frontier",
    rag: "good",
    agentic: "frontier",
  },
  "gemini-3.5-flash-lite": {
    chat: "basic",
    classification: "basic",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "basic",
  },

  // ── Mistral ───────────────────────────────────────────────────────────────
  "mistral-large-4-0": {
    chat: "basic",
    classification: "basic",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "good",
  },
  "mistral-small-4-0-26-03": {
    chat: "good",
    classification: "good",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "basic",
  },
  "mistral-5-nano": {
    chat: "good",
    classification: "basic",
    summarisation: "basic",
    code: "basic",
    rag: "good",
    agentic: "good",
  },

  // ── DeepSeek ──────────────────────────────────────────────────────────────
  "deepseek-v4-pro": {
    chat: "good",
    classification: "good",
    summarisation: "good",
    code: "good",
    rag: "good",
    agentic: "good",
  },
  "deepseek-flash": {
    chat: "good",
    classification: "good",
    summarisation: "good",
    code: "good",
    rag: "good",
    agentic: "good",
  },

  // ── Groq (open-weight, hosted) ────────────────────────────────────────────
  "openai/gpt-oss-120b": {
    chat: "good",
    classification: "good",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "basic",
  },
  "qwen/qwen3.8-27b": {
    chat: "basic",
    classification: "basic",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "basic",
  },
  "openai/gpt-oss-20b": {
    chat: "basic",
    classification: "basic",
    summarisation: "basic",
    code: "basic",
    rag: "basic",
    agentic: "basic",
  },
};

/**
 * Capability for a model/task pair. Unknown models fall back to the band
 * implied by their price tier rather than throwing: the engine must still
 * produce an honest number for a model we have not benchmarked.
 */
export function capabilityFor(
  modelId: string,
  task: TaskType,
  fallback: QualityBand = "good",
): QualityBand {
  return CAPABILITY[modelId]?.[task] ?? fallback;
}
