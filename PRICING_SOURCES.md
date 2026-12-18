# Pricing Sources

Every price in the cost engine, with the official URL and the date it was
checked. All prices are **USD per 1,000,000 tokens**, list price, standard
synchronous tier unless stated otherwise.

**All rows checked: 2026-12-18.** The catalogue that the app actually reads is
`src/lib/models/catalog.ts`; this file is the audit trail for it. If a price
here disagrees with the app, the app is wrong.

---

## OpenAI

Source: <https://platform.openai.com/docs/pricing> — checked 2026-12-18

- `gpt-6.3-astra` (flagship): input $8.00 / output $40.00 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-18
- `gpt-6.2-sol` (mid): input $2.00 / output $10.00 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-18
- `gpt-6-luna` (small): input $0.10 / output $0.50 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-18
- Prompt caching: cached input read $0.40 / $0.10 / $0.01 per 1M tokens respectively; cache writes $10.00 / $2.50 / $0.125 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-18
- Batch: 50% off input and output — <https://platform.openai.com/docs/pricing> — checked 2026-12-18

**Caveat:** these are short-context rates (≤272k tokens). Above that window
OpenAI bills long-context rates, which are higher (Astra: $16.00 / $60.00).

## Anthropic

Source: <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18

- `claude-fable-5-2` (flagship): input $8.00 / output $40.00 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18
- `claude-sonnet-5-5` (mid): input $2.00 / output $10.00 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18
- `claude-haiku-5-5` (small): input $0.10 / output $0.50 per 1M tokens — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18
- Prompt caching: write $10.00 (5m) / $16.00 (1h) per 1M tokens, read $0.20 per 1M tokens for Fable 5.2 — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18
- Prompt caching: write $2.50 (5m) / $4.00 (1h) per 1M tokens, read $0.10 per 1M tokens for Sonnet 5.5 — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18
- Prompt caching: write $0.125 (5m) / $0.20 (1h) per 1M tokens, read $0.01 per 1M tokens for Haiku 5.5 — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18
- Batch: 50% off both directions ($4.00 / $20.00 for Fable 5.2) — <https://platform.claude.com/docs/en/about-claude/pricing> — checked 2026-12-18

**Caveat:** cache-hit multipliers are not uniform. Fable 5.2 bills hits at
0.025× input, Sonnet 5.5 at 0.05×, everything else at 0.1×. The engine stores
the resulting per-token price rather than assuming a multiplier. Haiku 5.5
prices double for prompts above 100k tokens ($0.50 / $2.50).

## Google (Gemini)

Source: <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-18

- `gemini-4-carbon` (flagship): input $4.00 / output $20.00 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-18
- `gemini-4-neon` (mid): input $3.00 / output $15.00 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-18
- `gemini-3.5-flash-lite` (small): input $0.30 / output $2.50 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-18
- Context caching (read): $0.20 / $0.15 / $0.03 per 1M tokens — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-18
- Batch: 50% off — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-18

**Gap:** Gemini 4 models support implicit caching only, so no cache-write price
is published and the engine stores `null`. Flash Lite cache *storage* is billed
at $1.00 per 1M tokens per hour, which the engine does not model (it is a
time-based cost, not a per-request one).

## Mistral

Source: <https://docs.mistral.ai/inference/pricing> — checked 2026-12-18

- `mistral-large-4-0` (flagship): input $0.70 / output $2.10 per 1M tokens — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-18
- `mistral-small-4-0-26-03` (mid): input $0.15 / output $0.60 per 1M tokens — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-18
- `mistral-5-nano` (small): input $0.105 / output $0.30 per 1M tokens — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-18
- Prompt caching (read): $0.07 per 1M tokens for Large 4, $0.0125 for 5 Nano — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-18

**Derived:** the per-model batch table is rendered client-side and returned no
numbers. The pricing page FAQ states *"Batch processing, for high-volume work,
reduces the price by 50%"*, so `batchDiscount: 0.5` is arithmetic on that
published percentage, not a printed per-model figure.

**Gap:** no cache-write price is published for any Mistral model, and Small 4
lists no prompt-caching price at all.

## DeepSeek

Source: <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-18

- `deepseek-v4-pro` (flagship): input $1.32 / output $3.96 per 1M tokens at peak — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-18
- `deepseek-flash` (small): input $0.30 / output $1.20 per 1M tokens at peak — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-18
- Cache read: $0.044 (V4 Pro) / $0.006 (Flash) per 1M tokens at peak — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-18
- Off-peak: all rates are half price — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-18

**Caveat:** peak windows are 01:00–04:00 and 06:00–10:00 UTC, Monday–Friday.
The catalogue stores peak rates deliberately: a savings estimate built on
off-peak pricing would overstate what most teams actually pay.

**Gap:** DeepSeek publishes only two paid models, so there is no distinct
mid-tier. `deepseek-flash` serves as both mid and smallest. There is no batch
tier, and no separate cache-write fee — a cache miss bills at the normal input
rate.

## Groq (open-weight, hosted)

Source: <https://console.groq.com/docs/models> — checked 2026-12-18

- `openai/gpt-oss-120b` (flagship): input $0.33 / output $0.71 per 1M tokens — <https://console.groq.com/docs/models> — checked 2026-12-18
- `qwen/qwen3.8-27b` (mid): input $0.80 / output $4.00 per 1M tokens — <https://console.groq.com/docs/models> — checked 2026-12-18
- `openai/gpt-oss-20b` (small): input $0.17 / output $0.36 per 1M tokens — <https://console.groq.com/docs/models> — checked 2026-12-18
- Batch: 50% discount versus synchronous APIs — <https://console.groq.com/docs/batch> — checked 2026-12-18

**Derived:** Groq publishes the discount as a percentage, not a per-token
price. *"There is a 50% discount for cached input tokens"* → cached read is
stored as 0.5× input ($0.165 and $0.085).

**Gap:** `groq.com/pricing` now redirects to the homepage and serves no prices,
so the console models page is the live source. Llama models have moved to an
enterprise "contact sales" arrangement with no public price, which is why the
open-weight line-up here is gpt-oss and Qwen.

---

## How to re-verify

1. Open each URL above.
2. Compare against `src/lib/models/catalog.ts`.
3. Update both the catalogue and the `checkedOn` date.
4. `npm test` — the catalogue invariants test fails if a model loses a
   required price field or a provider drops below three models.
