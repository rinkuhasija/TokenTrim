import { MemoryLlmLedger, SupabaseLlmLedger, type LlmLedger } from "./llm-budget";
import { getSupabaseAdmin } from "./supabase";

interface LedgerGlobal {
  __tokentrimMemoryLedger?: MemoryLlmLedger;
}

/**
 * Pick the ledger for this request.
 *
 * With Supabase env vars present (production), the shared Postgres ledger is
 * the hard cap across all serverless instances. Without them (local dev), an
 * in-process ledger enforces the same rules for this process and is kept on
 * globalThis so Next's dev hot reloads do not quietly reset spend.
 */
export function getLlmLedger(): { ledger: LlmLedger; backend: "supabase" | "memory" } {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    return { ledger: new SupabaseLlmLedger(supabase), backend: "supabase" };
  }

  const globalStore = globalThis as typeof globalThis & LedgerGlobal;
  globalStore.__tokentrimMemoryLedger ??= new MemoryLlmLedger();
  return { ledger: globalStore.__tokentrimMemoryLedger, backend: "memory" };
}
