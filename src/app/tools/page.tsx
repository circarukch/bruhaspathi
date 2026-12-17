import type { Metadata } from "next";
import Link from "next/link";
import { TOOLS } from "./catalog";

export const metadata: Metadata = { title: "Tools" };

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Tools</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Every tool runs in your browser. Use it on your own lab data, or open its demo mode to learn the method on
        simulated data. Research and education use only; not for diagnosis.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {TOOLS.map((t) => (
          <Link key={t.href} href={t.href} className="card group flex flex-col transition-shadow hover:shadow-md">
            <span className="text-xs font-medium tracking-wide text-brand-600 uppercase">{t.tag}</span>
            <span className="mt-1 text-lg font-semibold group-hover:text-brand-700">{t.name}</span>
            <span className="mt-2 flex-1 text-sm text-muted">{t.blurb}</span>
            <span className="mt-4 text-sm font-medium text-brand-600">Open tool →</span>
          </Link>
        ))}
      </div>
      <div className="mt-10 rounded-xl border border-dashed border-line p-6 text-sm text-muted">
        <strong className="text-ink">Coming next:</strong> sequence alignment, gel band size estimator, ELISA standard
        curves and dilution/molarity calculators. Tell us which tool your lab needs most.
      </div>
    </div>
  );
}
