import Link from "next/link";

export const metadata = {
  title: "New audit",
};

/**
 * Placeholder route so the primary CTA never 404s.
 * Day 3 replaces this body with the workload form.
 */
export default function AuditPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <Link href="/" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
        ← TokenTrim
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">New audit</h1>
      <p className="mt-3 max-w-prose text-muted">
        The workload form lands here. You will describe each model you call, how much traffic it handles, and the
        quality bar you need — or paste a sentence in plain English and let the intake fill it in.
      </p>
    </main>
  );
}
