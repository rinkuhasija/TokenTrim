import Link from "next/link";

const steps = [
  {
    n: "01",
    title: "Describe the workload",
    body: "Which models you call, how many requests a month, prompt and response length, and what the job actually is. Or paste a sentence in plain English and let the intake fill the form for you.",
  },
  {
    n: "02",
    title: "Get the real cost",
    body: "Deterministic math against published provider prices: what you spend today, which cheaper models still clear your quality bar, and what caching, batching and routing add.",
  },
  {
    n: "03",
    title: "Share the report",
    body: "Every result gets its own public URL with a preview card. No login. Email only if you want it saved — and high-savings teams can book a call with Meterline.",
  },
];

const levers = [
  { name: "Model downgrade", detail: "Cheapest model that still meets your quality bar for that task." },
  { name: "Prompt caching", detail: "Bill the repeated prefix at the cache-hit rate instead of full input." },
  { name: "Batch pricing", detail: "Send the share of traffic that can wait 24 hours at the batch rate." },
  { name: "Routing", detail: "Send easy requests to a small model, keep the hard ones where they are." },
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2 focus-visible:rounded-sm">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-md bg-ink">
              <svg viewBox="0 0 16 16" className="size-4" fill="none">
                <path d="M3 5.5h10M4 8.5h8M6 11.5h4" stroke="#FBFAF7" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
            <span className="text-[15px] font-semibold tracking-tight">TokenTrim</span>
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-6">
            <a href="#how-it-works" className="hidden rounded-sm px-2 py-1 text-sm text-muted hover:text-ink sm:block">
              How it works
            </a>
            <a href="#levers" className="hidden rounded-sm px-2 py-1 text-sm text-muted hover:text-ink sm:block">
              What you save
            </a>
            <Link
              href="/audit"
              className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-ink/85"
            >
              Run the free audit
            </Link>
          </nav>
        </div>
      </header>

      <main id="main" className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-16 sm:pt-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              Free · No login · Results in under a minute
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.5rem]">
              Cut your LLM bill
              <br />
              without cutting quality.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Most teams send every request to a frontier model and never revisit it. Tell us what you run — we will show
              you the cheaper models that still pass your bar, and exactly what caching, batch pricing and routing would
              save each month.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/audit"
                className="rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-strong"
              >
                Audit my LLM spend — free
              </Link>
              <span className="text-sm text-muted">No email required to see your numbers.</span>
            </div>
          </div>

          <div aria-hidden="true" className="relative">
            <div className="absolute -inset-4 -z-10 rounded-3xl bg-accent-soft/70 blur-2xl" />
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-[0_1px_0_0_rgba(0,0,0,0.03),0_24px_48px_-24px_rgba(20,18,15,0.25)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Sample report</span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-strong">
                  −61%
                </span>
              </div>
              <p className="mt-3 text-sm font-medium">Support assistant · GPT-4-class</p>

              <div className="mt-5 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted">Today</p>
                  <p className="num mt-1 text-2xl font-semibold">$3,180</p>
                  <p className="text-xs text-muted">per month</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted">Optimised</p>
                  <p className="num mt-1 text-2xl font-semibold text-accent-strong">$1,244</p>
                  <p className="text-xs text-muted">per month</p>
                </div>
              </div>

              <div className="mt-5 flex items-baseline gap-2 rounded-lg bg-accent-soft px-3 py-2">
                <span className="num text-sm font-semibold text-accent-strong">$23,232</span>
                <span className="text-xs text-accent-strong/80">saved per year</span>
              </div>

              <ul className="mt-5 space-y-2.5">
                {[
                  { label: "Model downgrade", pct: 46 },
                  { label: "Prompt caching", pct: 31 },
                  { label: "Batch pricing", pct: 15 },
                  { label: "Smart routing", pct: 8 },
                ].map((row) => (
                  <li key={row.label} className="grid grid-cols-[8rem_1fr_2.25rem] items-center gap-3 text-xs">
                    <span className="text-muted">{row.label}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${row.pct}%` }} />
                    </span>
                    <span className="num text-right font-medium">{row.pct}%</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">
              Three inputs. One honest number.
            </h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {steps.map((step) => (
                <div key={step.n}>
                  <span className="num text-sm font-semibold text-accent">{step.n}</span>
                  <h3 className="mt-3 text-lg font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="levers" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Four levers, applied in order.</h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
                  Levers interact. Caching a prefix on a model you are about to replace is not a real saving, so we apply
                  them one at a time and never count the same dollar twice.
                </p>
              </div>
              <dl className="divide-y divide-line border-y border-line">
                {levers.map((lever) => (
                  <div key={lever.name} className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
                    <dt className="font-medium">{lever.name}</dt>
                    <dd className="text-sm leading-relaxed text-muted">{lever.detail}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-ink text-paper">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 py-14 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Find out what your workload should cost.</h2>
              <p className="mt-2 text-sm text-paper/70">Free, no account, and your email is asked for only after you see the result.</p>
            </div>
            <Link
              href="/audit"
              className="shrink-0 rounded-lg bg-paper px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-white"
            >
              Start the free audit
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-paper">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>TokenTrim — a free tool by Meterline.</p>
          <p>Estimates use published list prices. Every price is sourced in PRICING_SOURCES.md.</p>
        </div>
      </footer>
    </>
  );
}
