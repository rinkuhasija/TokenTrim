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
        F --> Q[(Supabase: reports, leads, usage)]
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
- **Hard daily cap:** before each call the route sums today's recorded spend
  from a `usage` table. Above `DAILY_LLM_BUDGET_USD` (default $5) it returns
  429 and the UI offers the manual form. The cap is enforced server-side, so a
  modified client cannot bypass it.
- **Rate limit per IP:** a fixed-window counter (per-IP, per-minute) with a
  maximum input length, both checked before any model call.
- **Bounded call:** capped output tokens, short timeout, and a model small
  enough that one intake costs a fraction of a cent. The expected cost per
  intake is written down in `PROMPTS.md`.
- **Latency:** intake is the only slow path and it is optional; the manual form
  computes results instantly in the browser.

## What changes at 10,000 reports a day

- **Cost engine:** already pure and stateless — scales horizontally for free.
  It stays in the request path because it is microseconds of arithmetic.
- **Database:** Supabase connection pooling (PgBouncer) and indexes on
  `reports.slug` and `usage.day`; move the daily usage sum to a single
  incrementing row per day instead of `sum()` over events.
- **OG images:** cache rendered images at the edge keyed by slug; they are
  immutable per report. Today they render per request.
- **Rate limiting:** move from Postgres counters to Upstash Redis (atomic
  `INCR` + TTL) so limits hold across regions.
- **LLM intake:** queue with a per-IP token bucket and a global budget; at that
  volume the intake price list (which model we call) gets re-checked weekly
  against the savings it produces. The daily cap stays.
- **Reports as static artefacts:** the report payload is immutable once
  written, so `/r/[slug]` can be fully prerendered / ISR with no per-request
  DB read on the hot path.
