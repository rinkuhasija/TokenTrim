import type { Model, ProviderId, ProviderMeta } from "./types";

/**
 * Every number below was read from the provider's official pricing page on
 * 2026-12-18. The URL for each row is on the model itself so a reader can go
 * from a UI figure straight to the source.
 *
 * Rules this file follows:
 *  1. No estimated prices. If a provider publishes no number, the field is
 *     `null` and the gap is written down in PRICING_SOURCES.md.
 *  2. Derived figures (arithmetic on a published percentage) carry a
 *     `derived` note saying exactly what was computed.
 *  3. DeepSeek publishes peak and off-peak rates. The catalogue stores peak,
 *     which is the conservative choice: savings are never overstated.
 */
export const PRICING_CHECKED_ON = "2026-12-18";

export const PROVIDER_META: Record<ProviderId, ProviderMeta> = {
  openai: {
    id: "openai",
    label: "OpenAI",
    pricingUrl: "https://platform.openai.com/docs/pricing",
    checkedOn: PRICING_CHECKED_ON,
    note: "Listed prices are short-context (≤272k tokens). Requests above that window bill at higher long-context rates.",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    pricingUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    checkedOn: PRICING_CHECKED_ON,
    note: "Cache-hit multipliers are model-specific: 0.025× for Fable 5.2, 0.05× for Sonnet 5.5, 0.1× for everything else.",
  },
  google: {
    id: "google",
    label: "Google (Gemini)",
    pricingUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    checkedOn: PRICING_CHECKED_ON,
    note: "Gemini 4 models support implicit caching only; no cache-write price is published.",
  },
  mistral: {
    id: "mistral",
    label: "Mistral",
    pricingUrl: "https://docs.mistral.ai/inference/pricing",
    checkedOn: PRICING_CHECKED_ON,
    note: "Batch prices are not printed per model. The pricing page states batch processing reduces price by 50%, so batch figures here are derived.",
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    pricingUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    checkedOn: PRICING_CHECKED_ON,
    note: "Two paid models only, so there is no distinct mid-tier. Peak hours are 01:00–04:00 and 06:00–10:00 UTC, Mon–Fri; off-peak is half price.",
  },
  groq: {
    id: "groq",
    label: "Groq",
    pricingUrl: "https://console.groq.com/docs/models",
    checkedOn: PRICING_CHECKED_ON,
    note: "groq.com/pricing no longer serves prices; the console models page is the live source. Llama is enterprise-only, so the open-weight line-up is gpt-oss and Qwen.",
  },
};

export const MODELS: readonly Model[] = [
  // ── OpenAI ────────────────────────────────────────────────────────────────
  {
    id: "gpt-6.3-astra",
    name: "GPT-6.3 Astra",
    provider: "openai",
    tier: "flagship",
    sourceUrl: "https://platform.openai.com/docs/pricing",
    pricing: {
      inputPerMTok: 8,
      outputPerMTok: 40,
      cacheReadPerMTok: 0.4,
      cacheWritePerMTok: 10,
      batchDiscount: 0.5,
    },
  },
  {
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    provider: "openai",
    tier: "mid",
    sourceUrl: "https://platform.openai.com/docs/pricing",
    pricing: {
      inputPerMTok: 2,
      outputPerMTok: 10,
      cacheReadPerMTok: 0.1,
      cacheWritePerMTok: 2.5,
      batchDiscount: 0.5,
    },
  },
  {
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    provider: "openai",
    tier: "small",
    sourceUrl: "https://platform.openai.com/docs/pricing",
    pricing: {
      inputPerMTok: 0.1,
      outputPerMTok: 0.5,
      cacheReadPerMTok: 0.01,
      cacheWritePerMTok: 0.125,
      batchDiscount: 0.5,
    },
  },

  // ── Anthropic ─────────────────────────────────────────────────────────────
  {
    id: "claude-fable-5-2",
    name: "Claude Fable 5.2",
    provider: "anthropic",
    tier: "flagship",
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    pricing: {
      inputPerMTok: 8,
      outputPerMTok: 40,
      cacheReadPerMTok: 0.2,
      cacheWritePerMTok: 10,
      batchDiscount: 0.5,
    },
    note: "Cache hits bill at 0.025× input. Cache writes shown are the 5-minute TTL; the 1-hour TTL costs $16/MTok.",
  },
  {
    id: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    provider: "anthropic",
    tier: "mid",
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    pricing: {
      inputPerMTok: 2,
      outputPerMTok: 10,
      cacheReadPerMTok: 0.1,
      cacheWritePerMTok: 2.5,
      batchDiscount: 0.5,
    },
    note: "Cache hits bill at 0.05× input.",
  },
  {
    id: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    provider: "anthropic",
    tier: "small",
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    pricing: {
      inputPerMTok: 0.1,
      outputPerMTok: 0.5,
      cacheReadPerMTok: 0.01,
      cacheWritePerMTok: 0.125,
      batchDiscount: 0.5,
    },
    note: "Prices shown apply to prompts up to 100k tokens. Above that: $0.50 input / $2.50 output per MTok.",
  },

  // ── Google (Gemini) ───────────────────────────────────────────────────────
  {
    id: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    provider: "google",
    tier: "flagship",
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    pricing: {
      inputPerMTok: 4,
      outputPerMTok: 20,
      cacheReadPerMTok: 0.2,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
    note: "Implicit caching only; explicit cache writes are not supported.",
  },
  {
    id: "gemini-4-neon",
    name: "Gemini 4 Neon",
    provider: "google",
    tier: "mid",
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    pricing: {
      inputPerMTok: 3,
      outputPerMTok: 15,
      cacheReadPerMTok: 0.15,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
    note: "Output price includes thinking tokens.",
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash Lite",
    provider: "google",
    tier: "small",
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    pricing: {
      inputPerMTok: 0.3,
      outputPerMTok: 2.5,
      cacheReadPerMTok: 0.03,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
    note: "Cache storage is billed separately at $1.00 per 1M tokens per hour.",
  },

  // ── Mistral ───────────────────────────────────────────────────────────────
  {
    id: "mistral-large-4-0",
    name: "Mistral Large 4",
    provider: "mistral",
    tier: "flagship",
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
    derived: "batchDiscount: page states batch processing reduces price by 50%.",
    pricing: {
      inputPerMTok: 0.7,
      outputPerMTok: 2.1,
      cacheReadPerMTok: 0.07,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
  },
  {
    id: "mistral-small-4-0-26-03",
    name: "Mistral Small 4",
    provider: "mistral",
    tier: "mid",
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
    derived: "batchDiscount: page states batch processing reduces price by 50%.",
    pricing: {
      inputPerMTok: 0.15,
      outputPerMTok: 0.6,
      cacheReadPerMTok: null,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
    note: "No prompt-caching price is published for this model.",
  },
  {
    id: "mistral-5-nano",
    name: "Mistral 5 Nano",
    provider: "mistral",
    tier: "small",
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
    derived: "batchDiscount: page states batch processing reduces price by 50%.",
    pricing: {
      inputPerMTok: 0.105,
      outputPerMTok: 0.3,
      cacheReadPerMTok: 0.0125,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
  },

  // ── DeepSeek ──────────────────────────────────────────────────────────────
  {
    id: "deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    provider: "deepseek",
    tier: "flagship",
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    pricing: {
      inputPerMTok: 1.32,
      outputPerMTok: 3.96,
      cacheReadPerMTok: 0.044,
      cacheWritePerMTok: null,
      batchDiscount: 0,
      offPeak: { inputPerMTok: 0.66, outputPerMTok: 1.98, cacheReadPerMTok: 0.022 },
    },
    note: "Peak rates. Off-peak is half price. Cache misses bill at the normal input rate, so there is no write fee.",
  },
  {
    id: "deepseek-flash",
    name: "DeepSeek V4.1 Flash",
    provider: "deepseek",
    tier: "small",
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    pricing: {
      inputPerMTok: 0.3,
      outputPerMTok: 1.2,
      cacheReadPerMTok: 0.006,
      cacheWritePerMTok: null,
      batchDiscount: 0,
      offPeak: { inputPerMTok: 0.15, outputPerMTok: 0.6, cacheReadPerMTok: 0.003 },
    },
    note: "Peak rates; off-peak is half price. No batch tier. This model is both DeepSeek's mid and smallest tier — the provider publishes only two paid models.",
  },

  // ── Groq (open-weight, hosted) ────────────────────────────────────────────
  {
    id: "openai/gpt-oss-120b",
    name: "GPT-OSS 120B (Groq)",
    provider: "groq",
    tier: "flagship",
    sourceUrl: "https://console.groq.com/docs/models",
    derived: "cacheReadPerMTok: page states a 50% discount for cached input tokens.",
    pricing: {
      inputPerMTok: 0.33,
      outputPerMTok: 0.71,
      cacheReadPerMTok: 0.165,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
  },
  {
    id: "qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B (Groq)",
    provider: "groq",
    tier: "mid",
    sourceUrl: "https://console.groq.com/docs/models",
    pricing: {
      inputPerMTok: 0.8,
      outputPerMTok: 4,
      cacheReadPerMTok: null,
      cacheWritePerMTok: null,
      batchDiscount: 0,
    },
    note: "Preview model. No prompt caching and no batch tier.",
  },
  {
    id: "openai/gpt-oss-20b",
    name: "GPT-OSS 20B (Groq)",
    provider: "groq",
    tier: "small",
    sourceUrl: "https://console.groq.com/docs/models",
    derived: "cacheReadPerMTok: page states a 50% discount for cached input tokens.",
    pricing: {
      inputPerMTok: 0.17,
      outputPerMTok: 0.36,
      cacheReadPerMTok: 0.085,
      cacheWritePerMTok: null,
      batchDiscount: 0.5,
    },
  },
] as const;

const MODELS_BY_ID = new Map(MODELS.map((model) => [model.id, model]));

/** Look up a model by its API id. Returns `undefined` for unknown ids. */
export function getModel(id: string): Model | undefined {
  return MODELS_BY_ID.get(id);
}

/** All models for one provider, in catalogue order. */
export function modelsByProvider(provider: ProviderId): readonly Model[] {
  return MODELS.filter((model) => model.provider === provider);
}

/**
 * True when this model can actually use the prompt-caching lever. Used by the
 * cost engine so we never claim a caching saving a provider cannot deliver.
 */
export function supportsPromptCaching(model: Model): boolean {
  return model.pricing.cacheReadPerMTok !== null;
}

/** True when the provider offers an asynchronous batch tier for this model. */
export function supportsBatch(model: Model): boolean {
  return model.pricing.batchDiscount > 0;
}
