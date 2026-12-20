import type { Metadata } from "next";
import Link from "next/link";
import { WorkloadForm } from "@/components/workload-form";

export const metadata: Metadata = {
  title: "New audit",
  description:
    "Describe each model you call, how much traffic it handles and the quality bar you need. See what you spend today and what you could save.",
};

export default function AuditPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6 py-10 sm:py-14">
      <Link href="/" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
        ← TokenTrim
      </Link>

      <header className="mt-6 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Describe your LLM workload</h1>
        <p className="mt-3 text-muted">
          Add one line per model you call. If a line has a quality bar, say so — the estimate will only ever recommend
          models that clear it, using published prices and public benchmarks.
        </p>
      </header>

      <div className="mt-10">
        <WorkloadForm />
      </div>
    </main>
  );
}
