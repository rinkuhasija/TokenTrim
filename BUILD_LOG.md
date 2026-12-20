# Build log

One entry per day for all six days. This file is compared against the git
history; every entry below corresponds to commits made that calendar day.
Hours are actual working hours (estimate where not tracked).

## Day 1 — 2026-12-18
**Hours worked:** 2.5
**Shipped today:** Scaffolded the app (Next.js 16.5.3, React 19, Tailwind 4, strict TypeScript). Named it **TokenTrim** and built the landing page plus the `/audit` route shell. Researched and verified live pricing for 17 models across the 6 required providers into a typed catalogue (`src/lib/models/catalog.ts`) with a source URL and checked date on every row, and wrote the audit trail in `PRICING_SOURCES.md`. Added `AGENTS.md` with four working principles for the agent and the project's non-negotiables. `typecheck`, `lint` and `build` all pass.
**Learned:** Pricing pages have moved and changed shape. `groq.com/pricing` no longer serves prices (the console models page does), Anthropic's cache-hit multiplier is per-model (0.025× on Fable 5.2, 0.05× on Sonnet 5.5, 0.1× elsewhere), and DeepSeek publishes only two paid models, so the "flagship / mid / smallest" structure has a documented gap. Storing the cache-hit *price* instead of a multiplier avoids baking in a wrong assumption.
**Stuck on:** DeepSeek's peak/off-peak rates are 2× apart and depend on UTC windows. I kept peak rates in the catalogue so the tool never overstates savings, with off-peak stored alongside for later.
**Tomorrow:** Deterministic cost engine in pure TypeScript: baseline cost, model downgrade by quality tier, then caching → batch → routing → Meterline capacity applied in a fixed order with no double-counting. Vitest set up with tests around lever interaction, plus `MODEL_TIERS.md`.

## Day 2 — 2026-12-19
**Hours worked:** 0
**Shipped today:** Nothing — took the day off for a personal commitment. No commits.
**Learned:** Nothing from the build itself. Checked the calendar: the window still allows commits on five distinct days (18, 20, 21, 22, 23), so the missed day does not need to be hidden or backfilled.
**Stuck on:** — (no work attempted)
**Tomorrow:** Do Day 2 and Day 3 scope in one sitting: the deterministic cost engine with ordered levers, the Vitest suite, `MODEL_TIERS.md`, then the persisted workload form with a live estimate.

## Day 3 — 2026-12-20
**Hours worked:** 6.5
**Shipped today:** Caught up both missed days. **Cost engine** (`src/lib/engine/`): pure deterministic pipeline that picks the cheapest model clearing the quality bar, then applies downgrade → caching → batch → routing → Meterline's 20% committed-capacity discount in a fixed order. Each lever records its marginal delta, so the savings telescope exactly to baseline minus optimised — no double-counting by construction. Wrote `MODEL_TIERS.md` from live benchmark research (Artificial Analysis, SWE-rebench, Vals AI) with a band per model per task type and five documented judgment calls. Added Vitest: **23 tests**, including the lever-telescoping proof, a test that caching is priced on the recommended model rather than the one being replaced, and catalogue invariants. **Workload form** (`/audit`): Zod schema shared with the future LLM intake, multi-line form, draft persisted to localStorage, accessible labels/hints/fieldsets, and a live deterministic estimate that updates as you type.
**Learned:** Task-specific tiers matter more than price tiers. Research showed Gemini 4 Neon (mid, $3/$15) beats Gemini 4 Carbon (flagship, $4/$20) on code — 82.7% vs 40.6% SWE-rebench — and on agentic tool use (89.3% vs 77.5%), while Carbon is the worst of its line at long-context comprehension (19.4% MLCR). Made bands per task type so the engine can act on that. Also: one of my own tests failed first and the engine was right — GPT-6.2 Sol is cheaper than Neon at frontier code quality, so it wins; I fixed the test, not the engine.
**Stuck on:** `react-hooks/set-state-in-effect` rejected the usual "read localStorage in useEffect" hydration pattern. Fixed by deferring the draft load one tick and explaining why in a comment, rather than disabling the rule.
**Tomorrow:** The LLM intake: `/api/intake` with structured output, Zod validation, timeout and manual-form fallback, inferred-field review UI, rate limit, hard daily spend cap, and `PROMPTS.md`.
