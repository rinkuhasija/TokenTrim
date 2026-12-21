import type { Model } from "@/lib/models/types";
import { MAX_INTAKE_CHARS } from "@/lib/schema/intake";
import { INTAKE_MAX_OUTPUT_TOKENS, INTAKE_SYSTEM_PROMPT } from "./intake-prompt";

/**
 * Hard ceiling on LLM spend per UTC day, in USD. The brief's limit is $5/day
 * and this is enforced on the server before every model call, never in the
 * browser.
 */
export const DAILY_LLM_BUDGET_USD = 5;

/** Per-IP intake allowance. Generous for a person retrying, useless for a bot. */
export const INTAKE_RATE_LIMIT = 8;
export const INTAKE_RATE_WINDOW_MS = 10 * 60 * 1000;

export interface LedgerLimits {
  dailyBudgetUsd: number;
  rateLimit: number;
  rateWindowMs: number;
}

export const DEFAULT_LIMITS: LedgerLimits = {
  dailyBudgetUsd: DAILY_LLM_BUDGET_USD,
  rateLimit: INTAKE_RATE_LIMIT,
  rateWindowMs: INTAKE_RATE_WINDOW_MS,
};

export interface ReserveInput {
  /** SHA-256 of the client IP plus a salt; the raw IP is never stored. */
  ipHash: string;
  modelId: string;
  /** Worst-case USD cost of the call about to be made. */
  reserveUsd: number;
  nowMs: number;
}

export type ReserveOutcome =
  | { ok: true; reservationId: string }
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number }
  | { ok: false; reason: "budget_exhausted" };

export interface LlmLedger {
  /** Atomically check the rate limit and daily budget, then reserve budget. */
  reserve(input: ReserveInput): Promise<ReserveOutcome>;
  /** Replace a reservation with the actual (or zero) cost once the call ends. */
  settle(
    reservationId: string,
    costUsd: number,
    tokens: { input: number; output: number },
  ): Promise<void>;
}

/** USD cost of one call at the model's standard input/output rates. */
export function costOfCall(model: Model, inputTokens: number, outputTokens: number): number {
  const safeIn = Number.isFinite(inputTokens) && inputTokens > 0 ? inputTokens : 0;
  const safeOut = Number.isFinite(outputTokens) && outputTokens > 0 ? outputTokens : 0;
  return (safeIn * model.pricing.inputPerMTok + safeOut * model.pricing.outputPerMTok) / 1_000_000;
}

/**
 * Worst-case cost of one intake call, reserved before the call is made.
 *
 * Token counts are bounded by UTF-8 bytes: BPE never produces more tokens
 * than bytes, each character is at most 4 UTF-8 bytes, and a chat-message
 * wrapper adds only a handful of tokens. Output is capped by
 * `max_output_tokens`. Reserving the bound means even concurrent requests and
 * a crash between call and settlement can never push spend past the cap.
 */
export function worstCaseReserveUsd(model: Model): number {
  const maxInputTokens = (INTAKE_SYSTEM_PROMPT.length + MAX_INTAKE_CHARS) * 4 + 64;
  return costOfCall(model, maxInputTokens, INTAKE_MAX_OUTPUT_TOKENS);
}

function utcDay(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

interface MemoryRow {
  id: string;
  ipHash: string;
  day: string;
  createdAt: number;
  reservedUsd: number;
  costUsd: number;
}

/**
 * In-process ledger used when Supabase is not configured (local dev, tests,
 * reviewer running `npm run dev`). Production uses `SupabaseLlmLedger`.
 * The route keeps one instance on `globalThis` so hot reloads do not reset it.
 */
export class MemoryLlmLedger implements LlmLedger {
  private rows: MemoryRow[] = [];
  private nextId = 1;
  private readonly limits: LedgerLimits;

  constructor(limits: Partial<LedgerLimits> = {}) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
  }

  async reserve(input: ReserveInput): Promise<ReserveOutcome> {
    const { ipHash, reserveUsd, nowMs } = input;
    const today = utcDay(nowMs);
    const windowStart = nowMs - this.limits.rateWindowMs;

    // Drop rows that can no longer affect today's budget or any rate window.
    this.rows = this.rows.filter((row) => row.day === today || row.createdAt > windowStart);

    const recent = this.rows.filter((row) => row.ipHash === ipHash && row.createdAt > windowStart);
    if (recent.length >= this.limits.rateLimit) {
      const oldest = Math.min(...recent.map((row) => row.createdAt));
      const retryMs = oldest + this.limits.rateWindowMs - nowMs;
      return {
        ok: false,
        reason: "rate_limited",
        retryAfterSeconds: Math.max(1, Math.ceil(retryMs / 1000)),
      };
    }

    const spentToday = this.rows
      .filter((row) => row.day === today)
      .reduce((sum, row) => sum + row.costUsd, 0);
    if (spentToday + reserveUsd > this.limits.dailyBudgetUsd + 1e-9) {
      return { ok: false, reason: "budget_exhausted" };
    }

    const id = `mem-${this.nextId++}`;
    this.rows.push({
      id,
      ipHash,
      day: today,
      createdAt: nowMs,
      reservedUsd: reserveUsd,
      costUsd: reserveUsd,
    });
    return { ok: true, reservationId: id };
  }

  async settle(
    reservationId: string,
    costUsd: number,
    tokens: { input: number; output: number },
  ): Promise<void> {
    void tokens;
    const row = this.rows.find((candidate) => candidate.id === reservationId);
    if (!row) return;
    // Never settle above the reservation: the reservation is the hard-cap bound.
    const actual = Number.isFinite(costUsd)
      ? Math.min(Math.max(costUsd, 0), row.reservedUsd)
      : row.reservedUsd;
    row.costUsd = actual;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * Postgres-backed ledger for production.
 *
 * `reserve_llm_call` (see supabase/schema.sql) takes a transaction-scoped
 * advisory lock, checks the per-IP window and today's sum, and inserts the
 * reservation in one statement — so concurrent serverless invocations cannot
 * both squeeze under the cap. Any database error is thrown and the route
 * fails closed (no model call).
 */
export class SupabaseLlmLedger implements LlmLedger {
  constructor(
    private readonly client: {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    },
    private readonly limits: LedgerLimits = DEFAULT_LIMITS,
  ) {}

  async reserve(input: ReserveInput): Promise<ReserveOutcome> {
    const { data, error } = await this.client.rpc("reserve_llm_call", {
      p_reserve_usd: input.reserveUsd,
      p_budget_usd: this.limits.dailyBudgetUsd,
      p_ip_hash: input.ipHash,
      p_window_seconds: Math.round(this.limits.rateWindowMs / 1000),
      p_rate_limit: this.limits.rateLimit,
      p_model: input.modelId,
    });
    if (error) throw new Error(`reserve_llm_call failed: ${error.message}`);

    const raw = Array.isArray(data) ? data[0] : data;
    const row = asRecord(raw);
    if (!row) throw new Error("reserve_llm_call returned no row");

    if (row.allowed === true) {
      const id = row.reservation_id;
      if (typeof id !== "string" && typeof id !== "number") {
        throw new Error("reserve_llm_call returned no reservation id");
      }
      return { ok: true, reservationId: String(id) };
    }

    if (row.reason === "rate_limited") {
      const retry = typeof row.retry_after_seconds === "number" ? row.retry_after_seconds : 60;
      return { ok: false, reason: "rate_limited", retryAfterSeconds: Math.max(1, Math.ceil(retry)) };
    }
    return { ok: false, reason: "budget_exhausted" };
  }

  async settle(
    reservationId: string,
    costUsd: number,
    tokens: { input: number; output: number },
  ): Promise<void> {
    const { error } = await this.client.rpc("settle_llm_call", {
      p_id: Number(reservationId),
      p_cost_usd: costUsd,
      p_input_tokens: Math.max(0, Math.round(tokens.input)),
      p_output_tokens: Math.max(0, Math.round(tokens.output)),
    });
    if (error) throw new Error(`settle_llm_call failed: ${error.message}`);
  }
}
