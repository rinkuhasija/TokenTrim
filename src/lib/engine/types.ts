import type { ProviderId } from "@/lib/models/types";

export const TASK_TYPES = [
  "chat",
  "classification",
  "summarisation",
  "code",
  "rag",
  "agentic",
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export const QUALITY_REQUIREMENTS = [
  "frontier",
  "good_enough",
  "cheapest",
] as const;

export type QualityRequirement = (typeof QUALITY_REQUIREMENTS)[number];

/** Where a model actually sits for a given task, independent of its price tier. */
export const QUALITY_RANK = {
  basic: 1,
  good: 2,
  frontier: 3,
} as const;

export type QualityBand = keyof typeof QUALITY_RANK;

/** The lowest band that satisfies each stated quality requirement. */
export const REQUIREMENT_MIN_RANK: Record<QualityRequirement, number> = {
  frontier: QUALITY_RANK.frontier,
  good_enough: QUALITY_RANK.good,
  cheapest: QUALITY_RANK.basic,
};

export interface WorkloadLine {
  id: string;
  label: string;
  providerId: ProviderId;
  modelId: string;
  requestsPerMonth: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  /** 0–1: share of input tokens that repeat on every request (system prompt, shared context). */
  cachedPrefixShare: number;
  /** 0–1: share of requests that can wait up to 24 hours for batch pricing. */
  batchableShare: number;
}

export type Workload = readonly WorkloadLine[];

/** Marginal saving of each lever, in the order the engine applies them. */
export interface LeverBreakdown {
  /** Moving traffic to the cheapest model that still clears the quality bar. */
  downgrade: number;
  /** Billing the repeated prefix at the chosen model's cache-read price. */
  caching: number;
  /** Discounting the share of traffic that can wait for a batch window. */
  batch: number;
  /** Sending the easiest share of traffic to the cheapest small model. */
  routing: number;
  /** Meterline committed-capacity discount on whatever spend is left. */
  committed: number;
}

export interface ModelOption {
  modelId: string;
  name: string;
  providerId: ProviderId;
  monthlyCost: number;
  band: QualityBand;
  /** One sentence on what you give up or gain versus the current model. */
  tradeoff: string;
}

export interface LineResult {
  lineId: string;
  label: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  currentModel: { id: string; name: string; providerId: ProviderId };
  /** Same as current when no cheaper model clears the bar. */
  recommendedModel: { id: string; name: string; providerId: ProviderId };
  /** True when the recommended model is the one the visitor is already on. */
  modelUnchanged: boolean;
  currentMonthlyCost: number;
  optimisedMonthlyCost: number;
  monthlySavings: number;
  levers: LeverBreakdown;
  reasoning: string;
  /** Up to three models that clear the bar, cheapest first, for the comparison table. */
  topOptions: ModelOption[];
}

export interface Report {
  currentMonthlySpend: number;
  optimisedMonthlySpend: number;
  monthlySavings: number;
  annualSavings: number;
  /** 0–1 fraction of current spend saved. */
  savingsPct: number;
  lines: LineResult[];
  leverTotals: LeverBreakdown;
  /** Savings under $50/month — the brief asks us to say so honestly, not inflate. */
  insignificantSavings: boolean;
}
