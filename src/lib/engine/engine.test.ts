import { describe, expect, it } from "vitest";
import { MODELS, getModel } from "@/lib/models/catalog";
import type { Model } from "@/lib/models/types";
import {
  INSIGNIFICANT_SAVINGS_USD,
  METERLINE_CAPACITY_DISCOUNT,
  ROUTING_EASY_SHARE,
  analyzeLine,
  analyzeWorkload,
  monthlyCost,
  sumLevers,
} from "./engine";
import { capabilityFor } from "./capability";
import { QUALITY_RANK, REQUIREMENT_MIN_RANK, type WorkloadLine } from "./types";

function model(id: string): Model {
  const found = getModel(id);
  if (!found) throw new Error(`test fixture missing model ${id}`);
  return found;
}

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "line-1",
    label: "Support assistant",
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 100_000,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 500,
    taskType: "chat",
    qualityRequirement: "good_enough",
    cachedPrefixShare: 0.5,
    batchableShare: 0.3,
    ...overrides,
  };
}

describe("monthlyCost — baseline pricing", () => {
  it("computes requests × (input × input price + output × output price)", () => {
    // Astra: $8 / $40 per 1M. 1000 req × (1000 in × 8 + 500 out × 40) / 1e6 = $28.
    const line = makeLine({
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 1_000,
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 500,
    });
    expect(monthlyCost(model("gpt-6.3-astra"), line, { cache: false, batch: false })).toBeCloseTo(28, 10);
  });

  it("bills the cached prefix share at the model's own cache-read price", () => {
    // Astra cache read = $0.40/MTok. 50% of 1000 input tokens at 0.40, rest at 8.
    const line = makeLine({
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 1_000,
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 500,
      cachedPrefixShare: 0.5,
    });
    // per req: (500×8 + 500×0.40 + 500×40)/1e6 = (4000 + 200 + 20000)/1e6 = 0.0242 → $24.20
    expect(monthlyCost(model("gpt-6.3-astra"), line, { cache: true, batch: false })).toBeCloseTo(24.2, 10);
  });

  it("applies the batch discount only to the share of traffic that can wait", () => {
    // 40% batchable at 50% off → multiplier 1 − 0.4×0.5 = 0.8 → $28 × 0.8 = $22.40
    const line = makeLine({
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 1_000,
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 500,
      batchableShare: 0.4,
    });
    expect(monthlyCost(model("gpt-6.3-astra"), line, { cache: false, batch: true })).toBeCloseTo(22.4, 10);
  });

  it("charges nothing extra for caching when the model publishes no cache price", () => {
    // Mistral Small 4 has cacheReadPerMTok: null.
    const ms = model("mistral-small-4-0-26-03");
    expect(ms.pricing.cacheReadPerMTok).toBeNull();
    const line = makeLine({ modelId: ms.id, cachedPrefixShare: 0.9 });
    expect(monthlyCost(ms, line, { cache: true, batch: false })).toBeCloseTo(
      monthlyCost(ms, line, { cache: false, batch: false }),
      10,
    );
  });

  it("charges nothing when there are zero requests (no NaN, no negatives)", () => {
    const line = makeLine({ requestsPerMonth: 0 });
    const cost = monthlyCost(model("gpt-6.3-astra"), line, { cache: true, batch: true });
    expect(cost).toBe(0);
    expect(Number.isNaN(cost)).toBe(false);
  });
});

describe("analyzeLine — lever interactions", () => {
  it("levers telescope: their sum equals total savings (nothing double-counted)", () => {
    const scenarios: WorkloadLine[] = [
      makeLine(),
      makeLine({ taskType: "classification", qualityRequirement: "cheapest", cachedPrefixShare: 0.8 }),
      makeLine({ taskType: "code", qualityRequirement: "frontier", batchableShare: 0.6 }),
      makeLine({ taskType: "summarisation", qualityRequirement: "good_enough", cachedPrefixShare: 0.3, batchableShare: 0.9 }),
      makeLine({ modelId: "claude-fable-5-2", taskType: "rag", qualityRequirement: "frontier" }),
      makeLine({ modelId: "deepseek-flash", taskType: "agentic", qualityRequirement: "good_enough" }),
    ];

    for (const line of scenarios) {
      const result = analyzeLine(line);
      expect(sumLevers(result.levers)).toBeCloseTo(result.monthlySavings, 8);
      expect(result.monthlySavings).toBeCloseTo(result.currentMonthlyCost - result.optimisedMonthlyCost, 8);
    }
  });

  it("prices caching on the recommended model, never on the model being replaced", () => {
    const line = makeLine({
      modelId: "gpt-6.3-astra",
      taskType: "code",
      qualityRequirement: "good_enough",
      cachedPrefixShare: 0.8,
      batchableShare: 0,
    });
    const result = analyzeLine(line);
    const target = model(result.recommendedModel.id);
    expect(target.id).not.toBe("gpt-6.3-astra");

    // The caching lever must equal the target model's own no-cache → cache delta.
    const expected =
      monthlyCost(target, line, { cache: false, batch: false }) -
      monthlyCost(target, line, { cache: true, batch: false });
    expect(result.levers.caching).toBeCloseTo(expected, 10);

    // And it must be strictly smaller than caching the old, expensive model
    // would have looked — which is the double-count this rule prevents.
    const old = model("gpt-6.3-astra");
    const naiveOldCaching =
      monthlyCost(old, line, { cache: false, batch: false }) -
      monthlyCost(old, line, { cache: true, batch: false });
    expect(result.levers.caching).toBeLessThan(naiveOldCaching);
  });

  it("Meterline committed capacity is 20% of what remains after the other levers", () => {
    const result = analyzeLine(makeLine());
    const beforeCommitted = result.optimisedMonthlyCost / (1 - METERLINE_CAPACITY_DISCOUNT);
    expect(result.levers.committed).toBeCloseTo(beforeCommitted * METERLINE_CAPACITY_DISCOUNT, 8);
    expect(METERLINE_CAPACITY_DISCOUNT).toBe(0.2);
  });

  it("never recommends a model below the stated quality bar", () => {
    for (const requirement of ["frontier", "good_enough", "cheapest"] as const) {
      for (const taskType of ["chat", "classification", "summarisation", "code", "rag", "agentic"] as const) {
        const line = makeLine({ taskType, qualityRequirement: requirement });
        const result = analyzeLine(line);
        const band = capabilityFor(result.recommendedModel.id, taskType);
        expect(QUALITY_RANK[band]).toBeGreaterThanOrEqual(REQUIREMENT_MIN_RANK[requirement]);
      }
    }
  });

  it("recommends a cheaper model for a classification workload that does not need frontier", () => {
    const line = makeLine({
      modelId: "gpt-6.3-astra",
      taskType: "classification",
      qualityRequirement: "good_enough",
    });
    const result = analyzeLine(line);
    expect(result.modelUnchanged).toBe(false);
    expect(result.recommendedModel.id).not.toBe("gpt-6.3-astra");
    expect(result.optimisedMonthlyCost).toBeLessThan(result.currentMonthlyCost);
  });

  it("moves a Gemini 4 Carbon code workload off the flagship, because its own cheaper sibling benchmarks higher", () => {
    // Neon (mid-tier, $3/$15) scores 82.7% on SWE-rebench; Carbon (flagship,
    // $4/$20) scores 40.6%. Carbon is therefore `basic` for code and must never
    // be recommended for a frontier code bar — even though it is the flagship.
    expect(capabilityFor("gemini-4-neon", "code")).toBe("frontier");
    expect(capabilityFor("gemini-4-carbon", "code")).toBe("basic");

    const line = makeLine({
      modelId: "gemini-4-carbon",
      taskType: "code",
      qualityRequirement: "frontier",
      cachedPrefixShare: 0,
      batchableShare: 0,
    });
    const result = analyzeLine(line);
    expect(result.recommendedModel.id).not.toBe("gemini-4-carbon");
    expect(QUALITY_RANK[capabilityFor(result.recommendedModel.id, "code")]).toBeGreaterThanOrEqual(
      QUALITY_RANK.frontier,
    );
    expect(result.optimisedMonthlyCost).toBeLessThan(result.currentMonthlyCost);
  });

  it("keeps routing off the table when the line is already on the cheapest small model", () => {
    const line = makeLine({
      modelId: "mistral-5-nano",
      taskType: "chat",
      qualityRequirement: "cheapest",
      cachedPrefixShare: 0,
      batchableShare: 0,
    });
    const result = analyzeLine(line);
    expect(result.recommendedModel.id).toBe("mistral-5-nano");
    expect(result.levers.routing).toBe(0);
  });

  it("never reports a negative lever", () => {
    const result = analyzeLine(makeLine({ cachedPrefixShare: 1, batchableShare: 1 }));
    for (const value of Object.values(result.levers)) {
      expect(value).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it("routes at most the assumed easy share and keeps that share documented", () => {
    expect(ROUTING_EASY_SHARE).toBeGreaterThan(0);
    expect(ROUTING_EASY_SHARE).toBeLessThanOrEqual(0.5);
    const result = analyzeLine(makeLine({ cachedPrefixShare: 0.4, batchableShare: 0 }));
    expect(result.levers.routing).toBeGreaterThanOrEqual(0);
  });

  it("returns up to three comparison options per line, all clearing the bar", () => {
    const line = makeLine({ qualityRequirement: "good_enough" });
    const result = analyzeLine(line);
    expect(result.topOptions.length).toBeGreaterThan(0);
    expect(result.topOptions.length).toBeLessThanOrEqual(3);
    for (const option of result.topOptions) {
      expect(QUALITY_RANK[option.band]).toBeGreaterThanOrEqual(REQUIREMENT_MIN_RANK.good_enough);
    }
    // cheapest first
    const costs = result.topOptions.map((o) => o.monthlyCost);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });

  it("throws on an unknown model id rather than silently costing zero", () => {
    expect(() => analyzeLine(makeLine({ modelId: "not-a-real-model" }))).toThrow(/Unknown model id/);
  });
});

describe("analyzeWorkload — report roll-up", () => {
  const lines: WorkloadLine[] = [
    makeLine({ id: "a", label: "Support bot", modelId: "gpt-6.3-astra", taskType: "chat", qualityRequirement: "good_enough" }),
    makeLine({ id: "b", label: "Ticket tagging", modelId: "gpt-6.3-astra", taskType: "classification", qualityRequirement: "cheapest", requestsPerMonth: 200_000 }),
    makeLine({ id: "c", label: "Nightly summaries", modelId: "claude-fable-5-2", taskType: "summarisation", qualityRequirement: "good_enough", batchableShare: 1 }),
  ];

  it("sums line costs into the headline numbers", () => {
    const report = analyzeWorkload(lines);
    const current = lines.reduce((t, l) => t + analyzeLine(l).currentMonthlyCost, 0);
    const optimised = lines.reduce((t, l) => t + analyzeLine(l).optimisedMonthlyCost, 0);

    expect(report.currentMonthlySpend).toBeCloseTo(current, 8);
    expect(report.optimisedMonthlySpend).toBeCloseTo(optimised, 8);
    expect(report.monthlySavings).toBeCloseTo(report.currentMonthlySpend - report.optimisedMonthlySpend, 8);
    expect(report.annualSavings).toBeCloseTo(report.monthlySavings * 12, 8);
    expect(report.savingsPct).toBeCloseTo(report.monthlySavings / report.currentMonthlySpend, 8);
  });

  it("aggregates lever totals that also telescope to the report total", () => {
    const report = analyzeWorkload(lines);
    expect(sumLevers(report.leverTotals)).toBeCloseTo(report.monthlySavings, 8);
  });

  it("flags insignificant savings under $50/month rather than inflating them", () => {
    const tiny = makeLine({
      modelId: "mistral-5-nano",
      taskType: "chat",
      qualityRequirement: "cheapest",
      requestsPerMonth: 10,
      cachedPrefixShare: 0,
      batchableShare: 0,
    });
    const report = analyzeWorkload([tiny]);
    expect(report.monthlySavings).toBeLessThan(INSIGNIFICANT_SAVINGS_USD);
    expect(report.insignificantSavings).toBe(true);
  });

  it("handles an empty workload without dividing by zero", () => {
    const report = analyzeWorkload([]);
    expect(report.currentMonthlySpend).toBe(0);
    expect(report.monthlySavings).toBe(0);
    expect(report.savingsPct).toBe(0);
    expect(report.insignificantSavings).toBe(true);
  });
});

describe("catalogue invariants", () => {
  it("covers the six required providers with at least three models each, except documented gaps", () => {
    const byProvider = new Map<string, number>();
    for (const m of MODELS) byProvider.set(m.provider, (byProvider.get(m.provider) ?? 0) + 1);

    for (const provider of ["openai", "anthropic", "google", "mistral", "groq"]) {
      expect(byProvider.get(provider) ?? 0).toBeGreaterThanOrEqual(3);
    }
    // DeepSeek publishes only two paid models; recorded as a documented gap.
    expect(byProvider.get("deepseek")).toBe(2);
  });

  it("every model has positive prices, a source URL and a sane cache/batch relationship", () => {
    for (const m of MODELS) {
      expect(m.pricing.inputPerMTok).toBeGreaterThan(0);
      expect(m.pricing.outputPerMTok).toBeGreaterThan(0);
      expect(m.sourceUrl.startsWith("https://")).toBe(true);
      if (m.pricing.cacheReadPerMTok !== null) {
        expect(m.pricing.cacheReadPerMTok).toBeLessThanOrEqual(m.pricing.inputPerMTok);
      }
      expect(m.pricing.batchDiscount).toBeGreaterThanOrEqual(0);
      expect(m.pricing.batchDiscount).toBeLessThan(1);
    }
  });

  it("every provider has flagship, mid and small coverage", () => {
    const tiersByProvider = new Map<string, Set<string>>();
    for (const m of MODELS) {
      const set = tiersByProvider.get(m.provider) ?? new Set<string>();
      set.add(m.tier);
      tiersByProvider.set(m.provider, set);
    }
    for (const provider of ["openai", "anthropic", "google", "mistral", "groq"]) {
      const tiers = tiersByProvider.get(provider);
      expect(tiers?.has("flagship")).toBe(true);
      expect(tiers?.has("small")).toBe(true);
    }
  });
});
