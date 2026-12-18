import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "TokenTrim — cut your LLM bill without cutting quality",
    template: "%s · TokenTrim",
  },
  description:
    "Describe your LLM workload and see what you would pay on every major provider, which cheaper model still meets your quality bar, and how much caching, batching and routing would save. Free, no login.",
  applicationName: "TokenTrim",
  openGraph: {
    type: "website",
    siteName: "TokenTrim",
    title: "TokenTrim — cut your LLM bill without cutting quality",
    description:
      "A free LLM spend audit. See your real monthly cost, the cheaper models that still meet your quality bar, and the savings you are leaving on the table.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "TokenTrim — cut your LLM bill without cutting quality",
    description:
      "A free LLM spend audit. Enter your workload, get a shareable cost report.",
  },
  robots: { index: true, follow: true },
};

/**
 * Typed explicitly instead of using Next's generated `LayoutProps<"/">` global:
 * CI runs `tsc --noEmit` before `next build`, when generated route types do
 * not exist yet.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-paper text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-paper"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
