# Tests

**Run everything:**

```bash
npm test
```

Vitest, Node environment, no network. The whole suite runs in under a second.

Current total: **23 tests** (cost engine + catalogue invariants).
LLM-output validation tests are added with the intake route (Day 4).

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

## What is deliberately **not** tested yet

- LLM output validation — added with `/api/intake` on Day 4 (schema tests: valid JSON, missing fields, wrong types, extra noise, timeout fallback).
- Rate limit and daily spend cap — added with the intake route on Day 4.
- UI — no component tests; the engine is where the money logic lives and where tests buy the most.
