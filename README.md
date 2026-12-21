# TokenTrim

**TokenTrim** is a free LLM cost optimizer: describe the models you call, how much traffic they handle and the quality bar you need, and it tells you — deterministically, against published list prices — what you spend today, which cheaper models would still meet your bar, and what prompt caching, batch pricing and routing would save each month. Every result gets a shareable public URL with a preview card. It is built as a lead-generation tool for **Meterline**, which sells discounted committed-use API capacity.

It is for engineering leads and founders who already ship an LLM feature and suspect they are overpaying. No login; email is asked for only after the result is on screen.

---

## Status

Day 4 of a 6-day build (started 2026-12-18, deadline 2026-12-23 11:59 PM IST).
See `BUILD_LOG.md` for what shipped each day and `RETRO.md` for the reflection.

Working today: the landing page, the **deterministic cost engine** (17 models,
6 providers, sourced prices, five ordered levers with no double-counting), the
**workload form** at `/audit` with a localStorage draft and a live estimate,
and the **plain-English intake** (`POST /api/intake`): strict JSON schema +
Zod validation, per-field "Inferred" badges in a review step that calculates
nothing until confirmed, graceful fallback to the manual form, per-IP rate
limiting and a hard $5/day spend cap enforced server-side.
Still to come: results page, shareable report URLs with OG images, lead
capture + email, CI and deployment.

## Screenshots & demo video

_Added on Day 6 once the deployed UI is final._

- Deployed URL: _Day 5_
- Demo video: _Day 6_

---

## Quick start

Requires Node.js 20.9+ (Next.js 16 minimum).

```bash
npm install
npm run dev          # http://localhost:3000
```

Quality gates:

```bash
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run build        # production build (Turbopack)
npm test             # Vitest — 50 tests
```

### Environment variables

Nothing is required to run the landing page or the cost engine locally. The
deployed app uses the following — values live in Vercel's project settings,
never in the repo. `.env.example` documents the names.

| Variable | Needed for | Where it is read |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Absolute URLs for Open Graph tags and share links | Server + client (public by design) |
| `OPENAI_API_KEY` | Plain-English intake | Server route handler only |
| `INTAKE_MODEL` | Optional intake model override (default `gpt-6-luna`; must exist in the catalogue) | Server only |
| `IP_HASH_SALT` | Salt for hashing client IPs in the spend ledger | Server only |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Saving reports and leads; shared LLM spend ledger (`supabase/schema.sql`) | Server only |
| `RESEND_API_KEY` / `RESEND_FROM` | Transactional report email | Server only |

The $5/day LLM cap is fixed in code (`DAILY_LLM_BUDGET_USD` in
`src/lib/server/llm-budget.ts`), not an environment variable, so it cannot be
loosened by a config mistake. Without `OPENAI_API_KEY` the intake shows a
clear fallback message and the manual form works end to end; without Supabase
env vars, local dev uses an in-process rate limit and spend ledger.

### Deploy

Hosted on Vercel. `main` is production; every pull request gets a preview URL.
CI runs lint, type-check and tests on every push to `main` (`.github/workflows/ci.yml`).

---

## Decisions

Five trade-offs, in the order they were made.

1. **Next.js 16 App Router over a Vite SPA.** The shareable report needs
   per-report Open Graph tags (`/r/[slug]`) and the LLM key must never reach
   the browser. A framework with server routes and streaming metadata gives
   both without a separate backend. Cost: heavier runtime than a static SPA —
   acceptable because the pages are mostly server-rendered HTML and one small
   SVG chart.

2. **No component library, hand-rolled Tailwind components.** shadcn/ui and
   MUI are allowed, but a report page is mostly typography and numbers. Owning
   ~10 small components keeps the mobile JavaScript bundle small (Lighthouse
   performance is a hard requirement at 85) and the design specific rather
   than template-shaped.

3. **Prices are typed code, not a database or live API.** `src/lib/models/catalog.ts`
   is the single source of truth, with a `sourceUrl` on every model. A test
   asserts catalogue invariants, prices arrive in git diffs, and the cost
   engine needs no network at request time. The trade-off is manual upkeep:
   re-verification is a documented routine in `PRICING_SOURCES.md`, and a
   stale price is a wrong answer, so the "checked on" date is shown to users.

4. **The LLM only parses plain English into form fields.** Everything that
   touches money — cost, model ranking, lever interaction — is pure
   deterministic TypeScript. The intake returns JSON that is validated against
   a Zod schema before a human sees it, every inferred field is marked, and
   the tool works fully with AI switched off.

5. **Conservative pricing where a provider publishes a range.** DeepSeek has
   peak and off-peak rates (2× apart) and Google's Gemini 4 models publish no
   cache-write price. The engine stores DeepSeek's peak rate and treats
   unpublishable cache fees as `null` rather than estimating. Savings are
   understated, never invented.
