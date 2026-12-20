# Model Tiers

How the cost engine decides which models are allowed to replace another. The
machine-readable copy of this file is `src/lib/engine/capability.ts`.

**Checked: 2026-12-20.**

## The bands

Every model gets a band **per task type**, independent of its price tier:

| Band | Meaning |
| --- | --- |
| `frontier` | Among the best publicly measured models for this task. Allowed when the user says "must stay frontier". |
| `good` | Adequate for production. Allowed for "good enough is fine" and "cheapest that works". |
| `basic` | Only safe when the bar is "cheapest that works". |

A stated requirement maps to a minimum band:
`must stay frontier → frontier`, `good enough is fine → good`, `cheapest that works → basic`.

Price tier (flagship / mid / small) and capability band are deliberately
**separate**. Two consequences the engine surfaces:

- **Gemini 4 Neon** is a *mid-tier* priced model but benchmarks **frontier** on
  code (82.7% SWE-rebench — the best score in the catalogue) and agentic
  (89.3% AutomationBench). It is allowed for "must stay frontier" work.
- **Gemini 4 Carbon** is Google's *flagship* but is `basic` for summarisation
  (19.4% MLCR — worst long-context score in the Gemini line), code and RAG. It
  is **not** allowed to stay on a "frontier" summarisation bar even though it
  is the most expensive Gemini.

## Sources

| Short name | Source | What it measures |
| --- | --- | --- |
| AA | <https://artificialanalysis.ai/leaderboards/models> | Artificial Analysis Intelligence Index and per-model task pages (AutomationBench, MLCR, GDP.pdf, FrontierCode, Terminal-Bench) |
| SWE-rebench | <https://swe-rebench.com/> | Real-world software-engineering task resolution (SWE-rebench, ±CI) |
| Vals | <https://www.vals.ai/> | Task-specific agentic evaluations |

**Could not be used at check time:** `lmarena.ai` returned HTTP 403 to the
fetcher; the BFCL leaderboard and `swebench.com/verified` are JavaScript-rendered
and returned no numbers. Those are not cited below, and no placement depends
on them.

## Placements

`F` = frontier · `G` = good · `B` = basic

| Model | Tier | chat | class. | summar. | code | rag | agentic | Key evidence |
| --- | --- | :--: | :--: | :--: | :--: | :--: | :--: | --- |
| gpt-6.3-astra | flagship | F | F | F | F | F | F | AA 61; SWE-rebench 79.3%; AutomationBench 84.5%; MLCR 41.1% |
| gpt-6.2-sol | mid | F | F | G | F | F | G | AA 54; SWE-rebench 72.7%; AutomationBench 68.9%; MLCR 37.2% |
| gpt-6-luna | small | B | B | B | B | B | B | AA 24; Terminal-Bench 12.6%; AutomationBench 45.9% |
| claude-fable-5-2 | flagship | F | F | F | F | F | F | AA 62; SWE-rebench 78.0%; AutomationBench 81.3%; MLCR 43.9% |
| claude-sonnet-5-5 | mid | G | G | F | G | G | G | AA 52; Terminal-Bench 65.2%; MLCR 41.7% |
| claude-haiku-5-5 | small | G | G | G | G | G | B | AA 34; MLCR 35.0%; AutomationBench 45.9% |
| gemini-4-carbon | flagship | F | F | **B** | **B** | **B** | F | AA 55; AutomationBench 77.5%; **MLCR 19.4%**; FrontierCode 40.6% |
| gemini-4-neon | mid | F | F | G | **F** | G | **F** | AA 59; **SWE-rebench 82.7%**; **AutomationBench 89.3%**; MLCR 31.7% |
| gemini-3.5-flash-lite | small | B | B | B | B | B | B | No AA index; Terminal-Bench 1.0%; MLCR 10.6% |
| mistral-large-4-0 | flagship | B | B | B | B | B | G | AA 24; FrontierCode 15.0%; AutomationBench 58.8%; MLCR 17.8% |
| mistral-small-4-0-26-03 | mid | G | G | B | B | B | B | No AA index — judgment (see below) |
| mistral-5-nano | small | G | B | B | B | G | G | AA 33; AutomationBench 75.2%; GDP.pdf 45.6% |
| deepseek-v4-pro | flagship | G | G | G | G | G | G | No AA index — judgment (see below) |
| deepseek-flash | small | G | G | G | G | G | G | AA 38; SWE-rebench 55.0%; AutomationBench 75.8%; Vals 61.46%; MLCR 32.2% |
| openai/gpt-oss-120b (Groq) | flagship | G | G | B | B | B | B | No AA index — judgment (see below) |
| qwen/qwen3.8-27b (Groq) | mid | B | B | B | B | B | B | No AA index; Terminal-Bench 5.6%; MLCR 22.8% |
| openai/gpt-oss-20b (Groq) | small | B | B | B | B | B | B | No AA index — judgment (see below) |

## Why the non-obvious placements

- **Gemini 4 Carbon is `basic` for summarisation, code and RAG.** Its AA
  intelligence index (55) is strong, but on long-context comprehension it scores
  19.4% MLCR, far below its peers, and on coding 40.6% FrontierCode vs 44.4%
  for the cheaper Neon. Recommending it for those tasks because it is the
  flagship would be exactly the mistake this tool exists to catch.
- **Gemini 4 Neon is `frontier` for code and agentic.** Highest SWE-rebench
  (82.7%) and AutomationBench (89.3%) in the catalogue, at $3/$15 versus
  Carbon's $4/$20.
- **gpt-6.2-sol is `frontier` for chat, classification, code and rag.** AA 54
  with SWE-rebench 72.7% — it beats several flagships from other vendors at a
  mid-tier price, so it is allowed to satisfy a "must stay frontier" bar.
- **claude-sonnet-5-5 is `frontier` only for summarisation.** MLCR 41.7% is
  second only to Fable 5.2; elsewhere it is a strong `good`.
- **claude-haiku-5-5 and deepseek-flash are `good` across most tasks.** Both
  post mid-tier benchmark numbers at small-model prices (AA 34 and 38). They
  are the engine's typical downgrade targets for "good enough" bars.
- **Mistral Large 4 is `good` only for agentic.** AA 24 and a 17.8% MLCR do not
  support `good` anywhere else despite being the flagship.

## Where I had to use judgment

Five models have **no published AA Intelligence Index** (the leaderboard shows
"–"). Where that is the case I placed the model by its vendor tier and the
partial data available, and recorded it here rather than inventing a score:

1. **mistral-small-4-0-26-03** — no index; AA's benchmark rows returned
   `0.0%` across the board, which is a harness failure rather than a measured
   result, so it was not used as evidence. Placed `good` for chat and
   classification (mid-tier vendor position) and `basic` elsewhere.
2. **deepseek-v4-pro** — no index, no long-context row. Placed `good` across
   the board by vendor tier. It is deliberately **not** `frontier` for any task
   because nothing public supports that claim.
3. **openai/gpt-oss-120b (Groq)** — no index; AA's agentic/coding runs failed
   (0.0%). Placed `good` for chat and classification (its actual use), `basic`
   for code, agentic, summarisation and RAG.
4. **openai/gpt-oss-20b (Groq)** — no index, no agentic row. Placed `basic`
   everywhere as the smallest open-weight model.
5. **qwen/qwen3.8-27b (Groq)** — no index; the few numbers that exist are weak
   (Terminal-Bench 5.6%, MLCR 22.8%). Placed `basic` everywhere.

`gemini-3.5-flash-lite` likewise has no index, but the data that does exist
(Terminal-Bench 1.0%, MLCR 10.6%) is clearly `basic`, so no judgment was
needed there.

## Re-checking

When a model is added, or a price change lands, re-run the sources above and
update both `capability.ts` and this table in the same commit.
