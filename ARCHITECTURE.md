# Architecture

> Day 1 of 6. This document is written up front to make the plan checkable, and
> updated whenever the implementation diverges from it.

## System diagram

```mermaid
flowchart TD
    subgraph Browser
        A[Landing page] --> B[Workload form]
        B -->|"localStorage draft"| B
        B -->|"optional: plain-English box"| C[POST /api/intake]
        B --> D[Live cost estimate]
        D --> E[Results page]
        E --> F[POST /api/reports]
        F --> G["/r/[slug] public report"]
        G --> H["/r/[slug]/opengraph-image"]
        F --> I[POST /api/leads]
        I --> J[POST /api/email]
    end

    subgraph Server["Next.js server (Vercel functions)"]
        C --> K[Rate limit + daily budget gate]
        K --> L[LLM structured output]
        L --> M[Zod validation]
        M -->|invalid / timeout| N[Fallback: manual form + message]
        D --> O[Cost engine — pure TypeScript]
        O --> P[(model catalogue)]
        F --> Q[(Supabase: reports, leads, llm_usage)]
        I --> Q
        J --> R[Resend transactional email]
    end
```

ASCII fallback:

```
browser ──► /audit (form, localStorage draft)
              │
              ├─ plain English ──► POST /api/intake ──► budget gate ──► LLM
              │                         ▲                                 │
              │                         └── Zod validation ◄──────────────┘
              │                               │ fail / timeout → manual form + notice
              ▼
        cost engine (pure TS) ◄── src/lib/models/catalog.ts (17 models, sourced prices)
              │
              ▼
        results ──► POST /api/reports ──► Supabase ──► /r/[slug]  (+ dynamic OG image)
              │
              └─ email optional ──► /api/leads ──► Supabase + Resend email
```

## Data flow: plain English to final report

1. **Input.** The visitor either fills the workload form or types a description
   ("support bot, 40k chats a month, long system prompt, nightly tagging job").
   Filling the form alone never calls an LLM.
2. **Intake (the only AI step).** `/api/intake` sends the description to an LLM
   with a strict JSON schema, a short timeout and a token cap. The response is
   parsed and validated with Zod. On any failure the route returns an error
   code and the UI falls back to the manual form with a plain message.
3. **Human review.** Extracted lines are shown in the form, with inferred
   fields marked. Nothing is costed until the visitor confirms.
4. **Cost engine.** Pure functions take the confirmed workload and the
   catalogue and return a per-line breakdown. No network, no AI, no clock.
5. **Report.** The full breakdown is persisted and given a random slug. The
   public page renders models, volumes and savings only — never email or
   company name.
6. **Share.** `/r/[slug]/opengraph-image` renders a card with the savings
   figure; the page carries Open Graph and Twitter card tags.

## Why this stack

- **Next.js 16 (App Router) + React 19 + strict TypeScript.** One deployable
  for UI and server routes; server-rendered share pages with per-report
  metadata; API keys stay server-side. TypeScript is non-negotiable for a
  money calculator — the pricing types make a missing cache price a compile
  error rather than a silent $0.
- **Tailwind 4.** No runtime CSS-in-JS and no component library to ship.
- **Zod** for the one boundary where untrusted shape arrives (LLM output).
- **Vitest** for fast unit tests on pure engine functions.
- **Supabase (Postgres)** for reports and leads, **Resend** for the report
  email, **Vercel** for hosting. All have free tiers and no private deps.

## Keeping LLM cost and latency bounded

- One server route can call an LLM. It is never called on page load, never on
  form submit, and never by the cost engine.
- **Hard daily cap:** before each call the route atomically **reserves** the
  call's worst-case cost in the `llm_usage` ledger: `(prompt + max input
  chars) × 4 bytes × input price + max_output_tokens × output price`, which is
  **$0.0037** on `gpt-6-luna`. The ledger sums today's (UTC) cost, rejects the
  call if the reservation would exceed `DAILY_LLM_BUDGET_USD` (fixed at $5 in
  code), and otherwise inserts the reservation before the model is called.
  After the call it is settled to the actual token cost; a failed call settles
  to $0; missing usage keeps the worst-case reservation. Because the check
  and insert run under a Postgres advisory lock (`reserve_llm_call` in
  `supabase/schema.sql`), concurrent serverless invocations cannot both slip
  under the cap. When the cap is hit the route returns `429
  daily_cap_reached` before calling the model and the UI keeps the manual
  form. Local dev without Supabase uses an in-process ledger with the same
  rules; if Supabase is configured but errors, the route fails closed (no
  model call).
- **Rate limit per IP:** 8 intake requests per 10 minutes per IP, counted
  from the same ledger rows (each attempt, including failed ones, leaves a
  row). The IP is salted-hashed before storage; raw IPs are never stored. Hit
  limit returns `429 rate_limited` with `Retry-After`. The request body is
  capped at 2,000 characters (`MAX_INTAKE_CHARS`) plus a 16 KB body ceiling,
  both checked before any model call.
- **Bounded call:** `max_output_tokens: 1400`, 15 s abort timeout, one small
  model (`gpt-6-luna`), `store: false`. Typical intake cost is about
  **$0.00037**; even the worst-case reservation supports 1,351 calls/day
  under the $5 cap. Full prompt and numbers are in `PROMPTS.md`.
- **Validation and fallback:** the model answers against a closed strict JSON
  schema (model ids and provider ids are enums). `parseIntakeJson()` in
  `src/lib/schema/intake.ts` re-validates with Zod, including the cross-field
  rule that the provider owns the model. The extracted lines are shown in a
  review state with per-field "Inferred" badges; the engine does not run and
  no cost is displayed until the visitor confirms. Any timeout, refusal,
  incomplete output, schema failure or missing key returns a typed error and
  the manual form still works untouched.
- **Latency:** intake is the only slow path and it is optional; the manual form
  computes results instantly in the browser.

## What changes at 10,000 reports a day

- **Cost engine:** already pure and stateless — scales horizontally for free.
  It stays in the request path because it is microseconds of arithmetic.
- **Database:** Supabase connection pooling (PgBouncer) and indexes on
  `reports.slug` and `llm_usage.day`; move the daily usage sum to a single
  incrementing row per day instead of `sum()` over events (the advisory lock
  stays the serialisation point, now on one row).
- **OG images:** cache rendered images at the edge keyed by slug; they are
  immutable per report. Today they render per request.
- **Rate limiting:** move from Postgres counters to Upstash Redis (atomic
  `INCR` + TTL) so limits hold across regions and do not share the database
  connection pool with budget reservations.
- **LLM intake:** queue with a per-IP token bucket and a global budget; at that
  volume the intake price list (which model we call) gets re-checked weekly
  against the savings it produces. The daily cap stays.
- **Reports as static artefacts:** the report payload is immutable once
  written, so `/r/[slug]` can be fully prerendered / ISR with no per-request
  DB read on the hot path.
