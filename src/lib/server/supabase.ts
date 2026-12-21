import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only helper: reads the service-role key from `process.env` and must
 * never be imported from a client component (the key bypasses row-level
 * security). Every module in `src/lib/server/` is server-side by convention.
 *
 * Returns null when Supabase is not configured, so local runs and builds work
 * without any secrets.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
