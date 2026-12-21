# Tests

**Run everything:**

```bash
npm test
```

Vitest, Node environment, no network. The whole suite runs in under a second.

Current total: **50 tests** across 4 files:
23 on the cost engine + catalogue invariants, 14 on LLM output validation,
4 on Responses payload parsing, and 9 on the spend ledger and cost bounds.
Added 2026-12-21 with the intake.

---

## `src/lib/engine/engine.test.ts`

### Baseline pricing — `monthlyCost()`

| Test | What it covers |
| --- | --- |
| `computes requests × (input × input price + output × output price)` | Baseline arithmetic for a known model. Hand-calculated: 1,000 requests × (1,000 in × $8 + 500 out × $40) / 1M = **$28**. |
| `bills the cached prefix share at the model's own cache-read price` | Caching uses Astra's $0.40/MTok cache-read rate, not a provider average. Hand-calculated result **$24.20**. |
| `applies the batch discount only to the share of traffic that can wait` | 40% batchable at 50% off gives a 0.8 multiplier → **$22.40**. |
| `charges nothing extra for caching when the model publishes no cache price` | Mistral Small 4 has `cacheReadPerMTok: null`; caching must be a no-op, not an invented price. |
| `charges nothing when there are zero requests (no NaN, no negatives)` | Zero-request edge case. |

### Lever interactions — `analyzeLine()`

| Test | What it covers |
| --- | --- |
| `levers telescope: their sum equals total savings (nothing double-counted)` | **The double-counting proof.** Across six different workloads, `downgrade + caching + batch + routing + committed === current − optimised`. If any lever were computed on a pre-downgrade base, or Meterline's 20% compounded an earlier lever, this identity would break. |
| `prices caching on the recommended model, never on the model being replaced` | Caching savings equal the *target* model's own cache delta, and are strictly less than the naive "cache the old expensive model" figure. This is the brief's explicit example of a fake saving. |
| `Meterline committed capacity is 20% of what remains after the other levers` | Committed discount is applied last to the residual bill, at exactly 20%. |
| `never recommends a model below the stated quality bar` | All 3 requirements × 6 task types (18 combinations): the recommended model's capability band always meets or exceeds the required rank. |
| `recommends a cheaper model for a classification workload that does not need frontier` | A GPT-6.3 Astra classification line on "good enough" is downgraded and costs less. |
| `moves a Gemini 4 Carbon code workload off the flagship, because its own cheaper sibling benchmarks higher` | The non-obvious benchmark finding: Carbon is `basic` for code, Neon is `frontier`, so the flagship is never recommended for a frontier code bar. |
| `keeps routing off the table when the line is already on the cheapest small model` | Routing cannot "save" anything once the line is already on the cheapest small model. |
| `never reports a negative lever` | All five levers are ≥ 0. |
| `routes at most the assumed easy share and keeps that share documented` | The routing assumption is bounded and stated in code. |
| `returns up to three comparison options per line, all clearing the bar` | 1–3 options, every one ≥ the required band, sorted cheapest first. |
| `throws on an unknown model id rather than silently costing zero` | A bad model id fails loudly instead of producing a fake $0. |

### Report roll-up — `analyzeWorkload()`

| Test | What it covers |
| --- | --- |
| `sums line costs into the headline numbers` | Multi-line totals, annual = monthly × 12, savings percentage. |
| `aggregates lever totals that also telescope to the report total` | The same no-double-count identity at report level. |
| `flags insignificant savings under $50/month rather than inflating them` | Honest under-$50 case is flagged, per the brief's "don't invent savings" rule. |
| `handles an empty workload without dividing by zero` | Empty report is all zeros, not `NaN`. |

### Catalogue invariants

| Test | What it covers |
| --- | --- |
| `covers the six required providers with at least three models each, except documented gaps` | 6 providers present; ≥3 models each; DeepSeek's documented 2-model gap is asserted so it cannot change silently. |
| `every model has positive prices, a source URL and a sane cache/batch relationship` | Every price > 0, every row has an `https://` source, cache read ≤ input price, batch discount in [0, 1). |
| `every provider has flagship, mid and small coverage` | Each provider covers the flagship and small tiers. |

---

## `src/lib/schema/intake.test.ts` — validating LLM output

| Test | What it covers |
| --- | --- |
| `accepts a valid structured response and keeps inferred field markers` | Happy path: valid JSON from the model validates and inferred field names survive. |
| `accepts valid JSON wrapped in a markdown fence or surrounding prose` | Parser tolerates a fenced block or a stray sentence, then validates strictly. |
| `rejects non-JSON output and JSON that is not the agreed shape` | Plain prose, broken JSON, wrong top-level object and array are all rejected. |
| `rejects a line that is missing a required field` | Missing `requestsPerMonth` or `inferredFields` fails validation. |
| `rejects invented model ids and providers that do not own the model` | Unknown `modelId` fails; valid model with the wrong provider fails; valid pair passes. |
| `rejects out-of-range, negative, or non-integer numbers` | Shares >1 or <0, negative or fractional requests, token counts over the bound, and strings for numbers all fail. |
| `rejects unknown enums and unknown inferred field names` | Bad task type, bad quality requirement, invented inferred field name, empty label fail. |
| `rejects extra properties the schema does not allow` | Extra keys on a line or at the top level are rejected (strict schema). |
| `rejects empty line lists and more than the maximum number of lines` | 0 lines fails; 6 passes; 7 fails. |
| `trims a valid description and rejects short, oversized or extra-keyed bodies` | Request boundary: trims, enforces 10..2000 characters, rejects extra fields. |
| `maps validated lines to form lines and removes inferredFields from the line itself` | `intakeToWorkload` maps fields, assigns ids, strips `inferredFields`, dedupes inferred entries. |
| `puts the strict schema in the API request and keeps every object closed` | JSON schema has `additionalProperties: false`, all properties required, model enum equals catalogue ids, inferred enum equals fields. |
| `lists every catalogue model id in the system prompt so the model cannot invent one` | Prompt includes every catalogue id and the no-invention / inference rules. |
| `sends the description as a user message after the system prompt, with no extra context` | Message shape: exactly system prompt + user description. |

## `src/lib/server/openai-responses.test.ts` — parsing the Responses payload

| Test | What it covers |
| --- | --- |
| `extracts structured output text and token usage from a completed response` | Happy path extracts `output_text` and `input_tokens`/`output_tokens`. |
| `treats a refusal as a failure even when text is present` | A refusal part fails the read, and billed usage is still returned. |
| `treats an incomplete (truncated) response as a failure and keeps usage` | `status: incomplete` (max output tokens) fails rather than accepting partial JSON. |
| `returns a failure for malformed payloads, empty output and missing usage becomes null` | Null/missing output/missing usage edge cases. |

## `src/lib/server/llm-budget.test.ts` — rate limit, hard cap, cost bounds

| Test | What it covers |
| --- | --- |
| `allows up to the per-IP limit in the window, then rate-limits with a retry hint` | 2 requests pass, 3rd is `rate_limited` with correct retry seconds; other IP unaffected; window expiry lets the IP back in. |
| `blocks when the worst-case reservation would push today's spend over the budget` | Daily cap blocks once reservations reach the budget. |
| `uses the reserve until settlement, then charges the actual cost so budget frees up` | Worst-case reservation blocks upfront; settling lower releases the difference. |
| `never settles above the reservation and never drops below zero` | A bogus actual cost cannot break the cap; negative cost clamps to zero. |
| `resets the budget at UTC midnight` | Spend is scoped to the UTC day. |
| `prices usage at catalogue rates and keeps the default cap at exactly $5/day` | Cost arithmetic at catalogue rates; default cap asserted as $5. |
| `worst-case reserve covers the maximum prompt, max user input and max output` | Reservation ≥ maximum possible call cost; reserve < $0.01; >500 worst-case calls fit in the cap. |
| `fails closed by throwing when the database RPC errors` | Supabase ledger throws on RPC error (no silent bypass). |
| `maps an allowed reservation and a rate-limited RPC row to typed outcomes` | Supabase RPC rows map to allowed / rate-limited / budget-exhausted outcomes. |

---

## What is deliberately **not** tested yet

- Live OpenAI call — no API key in the build environment; the route's fallback
  paths (missing key, bad input) were smoke-tested against `next start`.
- Route handler end-to-end with a mocked model response — planned with the
  lead/report routes on Day 5.
- Rate limiting on the lead form — comes with the lead route on Day 5.
- UI — no component tests; the engine is where the money logic lives and where
  tests buy the most.
