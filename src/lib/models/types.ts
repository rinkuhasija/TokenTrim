/**
 * Model catalogue types.
 *
 * All prices are USD per 1,000,000 tokens at the provider's published list
 * price for the standard (synchronous, non-batch) tier. Every number in
 * `catalog.ts` traces back to an official pricing page recorded in
 * `PRICING_SOURCES.md` at the repo root.
 */

export const PROVIDERS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
] as const;

export type ProviderId = (typeof PROVIDERS)[number];

/**
 * Position in a provider's own line-up. This is *not* a quality judgement —
 * it says where the model sits in the vendor's price ladder. Task-specific
 * capability ratings live in `capability.ts` (added with the cost engine).
 */
export type ModelTier = "flagship" | "mid" | "small";

/** DeepSeek bills input below list price outside its peak windows. */
export interface OffPeakPricing {
  inputPerMTok: number;
  outputPerMTok: number;
  cacheReadPerMTok: number | null;
}

export interface ModelPricing {
  inputPerMTok: number;
  outputPerMTok: number;
  /**
   * Price of an input token served from the prompt cache. `null` means the
   * provider does not offer prompt caching for this model, so the caching
   * lever must not be offered for it.
   */
  cacheReadPerMTok: number | null;
  /**
   * Price of writing a token into the prompt cache. `null` means the provider
   * publishes no separate write fee (a cache miss is simply billed at the
   * normal input rate).
   */
  cacheWritePerMTok: number | null;
  /**
   * Fraction off list price for asynchronous/batch work. `0` means the
   * provider offers no batch tier.
   */
  batchDiscount: number;
  offPeak?: OffPeakPricing;
}

export interface Model {
  /** Exact API model identifier. */
  id: string;
  /** Human-facing name used in the UI. */
  name: string;
  provider: ProviderId;
  tier: ModelTier;
  pricing: ModelPricing;
  /** Official page this row's numbers were read from. */
  sourceUrl: string;
  /**
   * Set when a figure is arithmetic on a published percentage rather than a
   * price printed on the page. The note says which figure and why.
   */
  derived?: string;
  /** Extra context worth surfacing next to the model in the UI. */
  note?: string;
}

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  /** Canonical pricing page, used by PRICING_SOURCES.md and the UI. */
  pricingUrl: string;
  /** ISO date the numbers below were last read from `pricingUrl`. */
  checkedOn: string;
  /** Documented gaps in this provider's published line-up. */
  note?: string;
}
