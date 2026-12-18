<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Working rules for this repo

**TokenTrim** is a free LLM cost-optimizer web app built for Meterline's hiring
assignment. A visitor describes their LLM workload and gets a deterministic
cost breakdown plus a shareable report URL.

## Four principles

Derived from Andrej Karpathy's public notes on AI coding agents. This repo is
not affiliated with him.

1. **Think before coding.** State assumptions before acting. If two readings of
   a request lead to different code, ask. Never silently guess a price, a
   schema field, or a benchmark placement.
2. **Simplicity first.** Write the smallest thing that solves the stated task.
   No speculative abstraction, no dependency that replaces 30 lines of code.
3. **Surgical changes.** Touch only what the task requires. No drive-by
   reformatting, no renaming next to a real change, no deleting comments that
   explain an edge case.
4. **Goal-driven execution.** Before editing, say how the result will be
   checked. Run that check. "It should work" is not a check.

## Commands

```bash
npm run dev        # local dev server
npm run build      # production build (Turbopack)
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # Vitest (added Day 2)
```

## Non-negotiables

- **TypeScript strict.** No `any` in committed code. No `@ts-ignore`.
- **The cost engine is pure and deterministic.** No `fetch`, no `Date.now()`,
  no randomness inside `src/lib/engine/`. Same input must always give the same
  output. This is what makes it testable and what the brief is grading.
- **AI is used in exactly one place:** turning plain English into structured
  workload lines. It never computes cost or picks a recommendation.
- **No secrets in the repo or the client bundle.** API keys are read from
  `process.env` inside route handlers only. Anything under `NEXT_PUBLIC_` is
  public — treat it that way.
- **Every price traces to a URL** in `PRICING_SOURCES.md`. No estimated numbers.
- **Accessibility is a requirement, not a polish pass.** Labelled inputs,
  visible focus, semantic landmarks, 4.5:1 body contrast.

## Before every commit

- Every changed line traces back to the task. If it doesn't, revert it.
- `npm run typecheck && npm run lint && npm test` all pass.
- Message is Conventional Commits, specific enough to read as a changelog
  entry: `fix: fall back to manual form when intake JSON fails schema`.
- `BUILD_LOG.md` for that day reflects what actually shipped.

## Where things live

```
src/app/            routes (App Router)
src/lib/models/     model catalogue + pricing (source of truth)
src/lib/engine/     deterministic cost engine
src/lib/schema/     Zod schemas shared by the form and the LLM intake
src/components/     UI
```
