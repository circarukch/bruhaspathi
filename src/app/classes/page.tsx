import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Live classes" };

const COURSES = [
  { title: "Molecular biology foundations", level: "Beginner", text: "DNA, RNA and proteins; the central dogma; reading sequences and the genetic code." },
  { title: "PCR and primer design in practice", level: "Intermediate", text: "How PCR works, designing and checking primers, troubleshooting failed reactions." },
  { title: "qPCR and gene expression analysis", level: "Intermediate", text: "Ct values, reference genes, ΔΔCt and Pfaffl, efficiency, statistics and MIQE reporting." },
  { title: "Genetic testing concepts for clinicians", level: "Professional", text: "What DNA tests measure, how results are produced in the lab, and their limits." },
];

export default function ClassesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Live online classes</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Small-group, instructor-led sessions for students, lab staff and doctors. Each class uses the Bruhaspathi tools on
        simulated data, so you practise the analysis as you learn it.
      </p>
      <div className="mt-4 inline-flex rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-700">
        Booking and payments open soon
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {COURSES.map((c) => (
          <div key={c.title} className="card">
            <div className="text-xs font-medium tracking-wide text-brand-600 uppercase">{c.level}</div>
            <div className="mt-1 text-lg font-semibold">{c.title}</div>
            <p className="mt-2 text-sm text-muted">{c.text}</p>
          </div>
        ))}
      </div>
      <p className="mt-8 text-sm text-muted">
        Meanwhile, try the <Link href="/tools" className="text-brand-600 underline">tools</Link> in their demo modes.
      </p>
    </div>
  );
}
