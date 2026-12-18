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
