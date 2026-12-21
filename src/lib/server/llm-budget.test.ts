import { describe, expect, it } from "vitest";
import { getModel } from "@/lib/models/catalog";
import { MAX_INTAKE_CHARS } from "@/lib/schema/intake";
import { INTAKE_MAX_OUTPUT_TOKENS, INTAKE_SYSTEM_PROMPT } from "./intake-prompt";
import {
  DAILY_LLM_BUDGET_USD,
  MemoryLlmLedger,
  SupabaseLlmLedger,
  costOfCall,
  worstCaseReserveUsd,
  type LedgerLimits,
} from "./llm-budget";

const LIMITS: LedgerLimits = {
  dailyBudgetUsd: 0.01,
  rateLimit: 2,
  rateWindowMs: 10 * 60 * 1000,
};

const MINUTE = 60 * 1000;
const T0 = Date.UTC(2026, 11, 21, 10, 0, 0);

function input(overrides: Partial<Parameters<MemoryLlmLedger["reserve"]>[0]> = {}) {
  return {
    ipHash: "ip-a",
    modelId: "gpt-6-luna",
    reserveUsd: 0.001,
    nowMs: T0,
    ...overrides,
  };
}

describe("spend ledger — rate limit and hard daily cap", () => {
  it("allows up to the per-IP limit in the window, then rate-limits with a retry hint", async () => {
    const ledger = new MemoryLlmLedger(LIMITS);
    expect((await ledger.reserve(input({ nowMs: T0 }))).ok).toBe(true);
    expect((await ledger.reserve(input({ nowMs: T0 + MINUTE }))).ok).toBe(true);

    const third = await ledger.reserve(input({ nowMs: T0 + 2 * MINUTE }));
    expect(third.ok).toBe(false);
    if (third.ok || third.reason !== "rate_limited") return;
    // First request leaves the window at T0 + 10 minutes.
    expect(third.retryAfterSeconds).toBeGreaterThan(7 * 60);
    expect(third.retryAfterSeconds).toBeLessThanOrEqual(8 * 60);

    // A different IP is unaffected by ip-a's limit.
    expect((await ledger.reserve(input({ ipHash: "ip-b", nowMs: T0 + 2 * MINUTE }))).ok).toBe(true);

    // Once the window has passed, ip-a can call again.
    const later = await ledger.reserve(input({ nowMs: T0 + 10 * MINUTE + 1 }));
    expect(later.ok).toBe(true);
  });

  it("blocks when the worst-case reservation would push today's spend over the budget", async () => {
    const ledger = new MemoryLlmLedger({ dailyBudgetUsd: 0.003, rateLimit: 100, rateWindowMs: 10 * MINUTE });
    expect((await ledger.reserve(input({ reserveUsd: 0.0015, nowMs: T0 }))).ok).toBe(true);
    expect((await ledger.reserve(input({ reserveUsd: 0.0015, nowMs: T0 }))).ok).toBe(true);

    const over = await ledger.reserve(input({ ipHash: "ip-b", reserveUsd: 0.0001, nowMs: T0 }));
    expect(over).toEqual({ ok: false, reason: "budget_exhausted" });
  });

  it("uses the reserve until settlement, then charges the actual cost so budget frees up", async () => {
    const ledger = new MemoryLlmLedger({ dailyBudgetUsd: 0.003, rateLimit: 100, rateWindowMs: 10 * MINUTE });
    const first = await ledger.reserve(input({ reserveUsd: 0.002, nowMs: T0 }));
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    // While unsettled, the worst case counts and blocks a second $0.002 call.
    expect((await ledger.reserve(input({ reserveUsd: 0.002, nowMs: T0 }))).ok).toBe(false);

    // The call actually cost $0.0002 — the difference is available again.
    await ledger.settle(first.reservationId, 0.0002, { input: 800, output: 250 });
    expect((await ledger.reserve(input({ reserveUsd: 0.002, nowMs: T0 }))).ok).toBe(true);
  });

  it("never settles above the reservation and never drops below zero", async () => {
    const ledger = new MemoryLlmLedger({ dailyBudgetUsd: 0.003, rateLimit: 100, rateWindowMs: 10 * MINUTE });
    const first = await ledger.reserve(input({ reserveUsd: 0.002, nowMs: T0 }));
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    // A bogus cost larger than the reservation must not break the cap.
    await ledger.settle(first.reservationId, 999, { input: 0, output: 0 });
    expect((await ledger.reserve(input({ reserveUsd: 0.002, nowMs: T0 }))).ok).toBe(false);

    // Negative cost is clamped to zero, freeing the whole reservation.
    const third = new MemoryLlmLedger({ dailyBudgetUsd: 0.001, rateLimit: 100, rateWindowMs: 10 * MINUTE });
    const reserved = await third.reserve(input({ reserveUsd: 0.001, nowMs: T0 }));
    if (!reserved.ok) return;
    await third.settle(reserved.reservationId, -5, { input: 0, output: 0 });
    expect((await third.reserve(input({ reserveUsd: 0.001, nowMs: T0 }))).ok).toBe(true);
  });

  it("resets the budget at UTC midnight", async () => {
    const ledger = new MemoryLlmLedger({ dailyBudgetUsd: 0.001, rateLimit: 100, rateWindowMs: MINUTE });
    const late = Date.UTC(2026, 11, 21, 23, 59, 0);
    expect((await ledger.reserve(input({ reserveUsd: 0.001, nowMs: late }))).ok).toBe(true);
    expect((await ledger.reserve(input({ reserveUsd: 0.001, nowMs: late + 1000 }))).ok).toBe(false);
    // Two minutes later it is the next UTC day.
    expect((await ledger.reserve(input({ reserveUsd: 0.001, nowMs: late + 2 * MINUTE }))).ok).toBe(true);
  });
});

describe("call cost bounds", () => {
  it("prices usage at catalogue rates and keeps the default cap at exactly $5/day", () => {
    const luna = getModel("gpt-6-luna");
    if (!luna) throw new Error("missing test model");
    // 1,000,000 input tokens at $0.10 + 1,000,000 output at $0.50 = $0.60.
    expect(costOfCall(luna, 1_000_000, 1_000_000)).toBeCloseTo(0.6, 12);
    expect(DAILY_LLM_BUDGET_USD).toBe(5);
  });

  it("worst-case reserve covers the maximum prompt, max user input and max output", () => {
    const luna = getModel("gpt-6-luna");
    if (!luna) throw new Error("missing test model");
    const reserve = worstCaseReserveUsd(luna);
    // 4 UTF-8 bytes per character bounds tokens for prompt and 2,000-char input.
    const actualMax = costOfCall(
      luna,
      (INTAKE_SYSTEM_PROMPT.length + MAX_INTAKE_CHARS) * 4,
      INTAKE_MAX_OUTPUT_TOKENS,
    );
    expect(reserve).toBeGreaterThanOrEqual(actualMax);
    // And one call is a tiny fraction of the $5 daily cap.
    expect(reserve).toBeLessThan(0.01);
    // At least 500 calls fit in the daily budget at worst-case pricing.
    expect(Math.floor(DAILY_LLM_BUDGET_USD / reserve)).toBeGreaterThan(500);
  });
});

describe("SupabaseLlmLedger", () => {
  it("fails closed by throwing when the database RPC errors", async () => {
    const ledger = new SupabaseLlmLedger(
      {
        rpc: async () => ({ data: null, error: { message: "connection refused" } }),
      },
      LIMITS,
    );
    await expect(ledger.reserve(input())).rejects.toThrow(/reserve_llm_call failed/);
  });

  it("maps an allowed reservation and a rate-limited RPC row to typed outcomes", async () => {
    const allow = new SupabaseLlmLedger(
      {
        rpc: async () => ({
          data: [{ allowed: true, reason: "ok", reservation_id: 42, retry_after_seconds: null }],
          error: null,
        }),
      },
      LIMITS,
    );
    expect(await allow.reserve(input())).toEqual({ ok: true, reservationId: "42" });

    const limited = new SupabaseLlmLedger(
      {
        rpc: async () => ({
          data: [{ allowed: false, reason: "rate_limited", reservation_id: null, retry_after_seconds: 95 }],
          error: null,
        }),
      },
      LIMITS,
    );
    expect(await limited.reserve(input())).toEqual({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 95,
    });

    const capped = new SupabaseLlmLedger(
      {
        rpc: async () => ({
          data: [{ allowed: false, reason: "budget_exhausted", reservation_id: null, retry_after_seconds: null }],
          error: null,
        }),
      },
      LIMITS,
    );
    expect(await capped.reserve(input())).toEqual({ ok: false, reason: "budget_exhausted" });
  });
});
