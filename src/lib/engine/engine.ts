import { MODELS, getModel, PROVIDER_META } from "@/lib/models/catalog";
import type { Model } from "@/lib/models/types";
import { capabilityFor } from "./capability";
import { BAND_LABELS, REQUIREMENT_LABELS, TASK_LABELS } from "./labels";
import {
  QUALITY_RANK,
  REQUIREMENT_MIN_RANK,
  type LeverBreakdown,
  type LineResult,
  type ModelOption,
  type QualityBand,
  type Report,
  type TaskType,
  type Workload,
  type WorkloadLine,
} from "./types";

/**
 * Cost engine — pure, deterministic, no I/O, no clock, no randomness.
 *
 * Lever order (and why):
 *   1. Downgrade  — pick the cheapest model that still clears the bar first,
 *                   because every later lever prices against that model.
 *   2. Caching    — the cached prefix is billed at the *chosen* model's cache
 *                   price. Caching a model we are about to replace is not a
 *                   real saving, so this can never be counted on the old model.
 *   3. Batch      — discounts the share of traffic that can wait, on the
 *                   post-cache, post-downgrade bill.
 *   4. Routing    — the easiest slice of the remaining traffic moves to the
 *                   cheapest small model; never more than the measured saving.
 *   5. Committed  — Meterline's flat 20% comes off whatever spend is left last,
 *                   so it compounds nothing and double-counts nothing.
 *
 * Each lever records the marginal change it caused: before-minus-after at its
 * own step. The savings therefore telescope exactly to
 * `baseline − optimised`, which is asserted in the test suite.
 */

/** Flat 20% discount on committed-use capacity (stated assumption from the brief). */
export const METERLINE_CAPACITY_DISCOUNT = 0.2;

/**
 * Share of requests on a line assumed to be "easy" enough for the cheapest
 * small model when routing is applied. 30% is the conservative middle: most
 * production chat traffic is simple, but we do not want to overstate it.
 */
export const ROUTING_EASY_SHARE = 0.3;

/** Below this monthly saving the report should say "you are already efficient". */
export const INSIGNIFICANT_SAVINGS_USD = 50;

interface CostOptions {
  /** Apply the prompt-caching price for the cached prefix share. */
  cache: boolean;
  /** Apply the batch discount to the batchable share. */
  batch: boolean;
  /** Override the request count (used to price a routed slice of traffic). */
  requests?: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Monthly cost of running `line` entirely on `model`.
 *
 * Caching is modelled at steady state: `cachedPrefixShare` of input tokens are
 * assumed to be already in the cache and bill at the cache-read price, and the
 * one-off cache-write cost is ignored because it amortises to nothing over a
 * month of traffic. The model's own cache-read price is used — never a
 * provider-average multiplier.
 */
export function monthlyCost(model: Model, line: WorkloadLine, opts: CostOptions): number {
  const requests = nonNegative(opts.requests ?? line.requestsPerMonth);
  if (requests === 0) return 0;

  const p = model.pricing;
  const cachedShare =
    opts.cache && p.cacheReadPerMTok !== null ? clamp01(line.cachedPrefixShare) : 0;
  const cachedTokens = nonNegative(line.inputTokensPerRequest) * cachedShare;
  const freshTokens = nonNegative(line.inputTokensPerRequest) - cachedTokens;

  const inputPerRequest =
    (freshTokens * p.inputPerMTok + cachedTokens * (p.cacheReadPerMTok ?? p.inputPerMTok)) / 1_000_000;
  const outputPerRequest = (nonNegative(line.outputTokensPerRequest) * p.outputPerMTok) / 1_000_000;

  const batchShare = opts.batch && p.batchDiscount > 0 ? clamp01(line.batchableShare) : 0;
  const perRequest = (inputPerRequest + outputPerRequest) * (1 - batchShare * p.batchDiscount);

  return requests * perRequest;
}

function tierDefaultBand(model: Model): QualityBand {
  return model.tier === "small" ? "basic" : "good";
}

function bandFor(model: Model, task: TaskType): QualityBand {
  return capabilityFor(model.id, task, tierDefaultBand(model));
}

function canMeetBar(model: Model, task: TaskType, requirementRank: number): boolean {
  return QUALITY_RANK[bandFor(model, task)] >= requirementRank;
}

function requireModel(id: string): Model {
  const model = getModel(id);
  if (!model) throw new Error(`Unknown model id: ${id}`);
  return model;
}

/** Every model that clears the stated quality bar, cheapest first. */
function candidatesFor(line: WorkloadLine): Model[] {
  const minRank = REQUIREMENT_MIN_RANK[line.qualityRequirement];
  return MODELS.filter((model) => canMeetBar(model, line.taskType, minRank)).sort(
    (a, b) => monthlyCost(a, line, { cache: true, batch: true }) - monthlyCost(b, line, { cache: true, batch: true }),
  );
}

function pickTarget(line: WorkloadLine): Model {
  const candidates = candidatesFor(line);
  // Candidates are never empty (frontier models exist), but falling back to
  // the current model is safer than throwing on a future catalogue edit.
  return candidates[0] ?? requireModel(line.modelId);
}

/**
 * Cheapest small-tier model, if sending the easy share there beats the chosen
 * target. Returns null when routing would not save anything.
 */
function pickRoutedTarget(line: WorkloadLine, target: Model): Model | null {
  const targetCost = monthlyCost(target, line, { cache: true, batch: true });
  let best: Model | null = null;
  let bestCost = targetCost;
  for (const model of MODELS) {
    if (model.tier !== "small") continue;
    if (model.id === target.id) continue;
    const cost = monthlyCost(model, line, { cache: true, batch: true });
    if (cost < bestCost) {
      best = model;
      bestCost = cost;
    }
  }
  return best;
}

function emptyLevers(): LeverBreakdown {
  return { downgrade: 0, caching: 0, batch: 0, routing: 0, committed: 0 };
}

export function sumLevers(levers: LeverBreakdown): number {
  return levers.downgrade + levers.caching + levers.batch + levers.routing + levers.committed;
}

function describeLevers(levers: LeverBreakdown): string {
  const parts: string[] = [];
  if (levers.caching > 0.005) parts.push("caching the repeated prefix");
  if (levers.batch > 0.005) parts.push("batching the traffic that can wait");
  if (levers.routing > 0.005) parts.push("routing the easiest requests to a small model");
  if (levers.committed > 0.005) parts.push("Meterline committed capacity");
  return parts.join(", ");
}

function buildTradeoff(model: Model, line: WorkloadLine, currentCost: number, requiredRank: number): string {
  const band = bandFor(model, line.taskType);
  const cost = monthlyCost(model, line, { cache: true, batch: true });
  const meetsExactly = QUALITY_RANK[band] === requiredRank;

  const capability = meetsExactly
    ? "Cheapest that clears your bar"
    : `Above your bar (${BAND_LABELS[band]}) — more model than this task needs`;

  if (currentCost <= 0) return capability;

  const deltaPct = Math.round(((cost - currentCost) / currentCost) * 100);
  if (deltaPct === 0) return `${capability} · same cost as today`;
  return deltaPct < 0
    ? `${capability} · ${Math.abs(deltaPct)}% cheaper than today`
    : `${capability} · ${deltaPct}% more than today`;
}

function buildReasoning(
  line: WorkloadLine,
  current: Model,
  target: Model,
  baseline: number,
  levers: LeverBreakdown,
): string {
  const task = TASK_LABELS[line.taskType].toLowerCase();

  if (target.id !== current.id) {
    const cutPct = baseline > 0 ? Math.round((levers.downgrade / baseline) * 100) : 0;
    return `Switch from ${current.name} to ${target.name}: it still clears your "${REQUIREMENT_LABELS[line.qualityRequirement]}" bar for ${task} and is ${cutPct}% cheaper before the other levers.`;
  }

  const extras = describeLevers(levers);
  if (extras.length === 0) {
    return `${current.name} is already the cheapest model that clears your bar for ${task}, and caching, batching and routing do not apply to this line.`;
  }
  return `${current.name} is already the cheapest model that clears your bar for ${task}. The remaining savings come from ${extras}.`;
}

/** Analyse one workload line through the full lever pipeline. */
export function analyzeLine(line: WorkloadLine): LineResult {
  const current = requireModel(line.modelId);
  const requiredRank = REQUIREMENT_MIN_RANK[line.qualityRequirement];

  // Step 0 — what the visitor pays today: no cache, no batch, no discount.
  const baseline = monthlyCost(current, line, { cache: false, batch: false });

  // Step 1 — downgrade to the cheapest model that clears the bar.
  const target = pickTarget(line);
  const afterDowngrade = monthlyCost(target, line, { cache: false, batch: false });
  const downgrade = baseline - afterDowngrade;

  // Step 2 — cache the repeated prefix, priced on the chosen model.
  const afterCache = monthlyCost(target, line, { cache: true, batch: false });
  const caching = afterDowngrade - afterCache;

  // Step 3 — batch the share of traffic that can wait.
  const afterBatch = monthlyCost(target, line, { cache: true, batch: true });
  const batch = afterCache - afterBatch;

  // Step 4 — route the easy share to the cheapest small model.
  let afterRouting = afterBatch;
  let routing = 0;
  const routed = pickRoutedTarget(line, target);
  if (routed) {
    const stayed = monthlyCost(target, line, {
      cache: true,
      batch: true,
      requests: line.requestsPerMonth * (1 - ROUTING_EASY_SHARE),
    });
    const moved = monthlyCost(routed, line, {
      cache: true,
      batch: true,
      requests: line.requestsPerMonth * ROUTING_EASY_SHARE,
    });
    const candidate = stayed + moved;
    // Never report a negative lever: if routing does not help, drop it.
    if (candidate < afterBatch) {
      routing = afterBatch - candidate;
      afterRouting = candidate;
    }
  }

  // Step 5 — Meterline committed capacity on whatever is left.
  const optimised = afterRouting * (1 - METERLINE_CAPACITY_DISCOUNT);
  const committed = afterRouting - optimised;

  const levers: LeverBreakdown = { downgrade, caching, batch, routing, committed };
  const monthlySavings = baseline - optimised;

  const topOptions: ModelOption[] = candidatesFor(line)
    .slice(0, 3)
    .map((model) => ({
      modelId: model.id,
      name: model.name,
      providerId: model.provider,
      monthlyCost: monthlyCost(model, line, { cache: true, batch: true }),
      band: bandFor(model, line.taskType),
      tradeoff: buildTradeoff(model, line, baseline, requiredRank),
    }));

  return {
    lineId: line.id,
    label: line.label,
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    currentModel: { id: current.id, name: current.name, providerId: current.provider },
    recommendedModel: { id: target.id, name: target.name, providerId: target.provider },
    modelUnchanged: target.id === current.id,
    currentMonthlyCost: baseline,
    optimisedMonthlyCost: optimised,
    monthlySavings,
    levers,
    reasoning: buildReasoning(line, current, target, baseline, levers),
    topOptions,
  };
}

function addLevers(a: LeverBreakdown, b: LeverBreakdown): LeverBreakdown {
  return {
    downgrade: a.downgrade + b.downgrade,
    caching: a.caching + b.caching,
    batch: a.batch + b.batch,
    routing: a.routing + b.routing,
    committed: a.committed + b.committed,
  };
}

/** Analyse every line and roll the numbers up into a report. */
export function analyzeWorkload(workload: Workload): Report {
  const lines = workload.map(analyzeLine);

  let currentMonthlySpend = 0;
  let optimisedMonthlySpend = 0;
  let monthlySavings = 0;
  let leverTotals = emptyLevers();

  for (const line of lines) {
    currentMonthlySpend += line.currentMonthlyCost;
    optimisedMonthlySpend += line.optimisedMonthlyCost;
    monthlySavings += line.monthlySavings;
    leverTotals = addLevers(leverTotals, line.levers);
  }

  return {
    currentMonthlySpend,
    optimisedMonthlySpend,
    monthlySavings,
    annualSavings: monthlySavings * 12,
    savingsPct: currentMonthlySpend > 0 ? monthlySavings / currentMonthlySpend : 0,
    lines,
    leverTotals,
    insignificantSavings: monthlySavings < INSIGNIFICANT_SAVINGS_USD,
  };
}

/** Human label for a provider id, reading from the single catalogue metadata. */
export function providerLabel(providerId: keyof typeof PROVIDER_META): string {
  return PROVIDER_META[providerId].label;
}
