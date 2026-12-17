import Link from "next/link";
import { TOOLS } from "./tools/catalog";

export default function Home() {
  return (
    <>
      <section className="border-b border-line bg-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="text-sm font-medium tracking-wide text-brand-600 uppercase">Life-science tools · Live classes</p>
            <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-tight md:text-5xl">
              Molecular biology tools your lab can trust, and classes that explain them.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted">
              Analyse sequences, design primers and calculate gene expression in the browser, on your own data or on
              realistic simulations. Your files never leave your computer.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/tools" className="btn-primary px-5 py-2.5 text-base">Open the tools</Link>
              <Link href="/classes" className="btn-secondary px-5 py-2.5 text-base">See live classes</Link>
            </div>
          </div>
          <HeroArt />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-semibold tracking-tight">Start with three essentials</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} className="card group transition-shadow hover:shadow-md">
              <div className="text-xs font-medium tracking-wide text-brand-600 uppercase">{t.tag}</div>
              <div className="mt-1 text-lg font-semibold group-hover:text-brand-700">{t.name}</div>
              <p className="mt-2 text-sm text-muted">{t.blurb}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-3">
          <Feature title="Private by design" text="Files are read and processed inside your browser. Nothing is uploaded, so patient and unpublished data stay with you." />
          <Feature title="Validated methods" text="Published, standard methods: SantaLucia nearest-neighbour Tm (checked against Primer3), Livak and Pfaffl ΔΔCt, Welch t-tests. Each tool says which method it uses." />
          <Feature title="Real data or simulation" text="Every tool has a demo mode with synthetic data and short explanations, so students and new staff can learn safely." />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="grid items-center gap-8 rounded-2xl bg-brand-900 px-8 py-10 text-white md:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-2xl font-semibold">Live online classes</h2>
            <p className="mt-2 text-brand-100">
              Small-group sessions on molecular biology, genetics and lab data analysis, taught with the same tools. Book
              a seat, join online, and keep the recordings.
            </p>
          </div>
          <div className="md:text-right">
            <Link href="/classes" className="btn bg-white px-5 py-2.5 text-base text-brand-900 hover:bg-brand-50">View the class plan</Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Feature({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </div>
  );
}

function HeroArt() {
  // Decorative double helix built from sine curves
  const pts = Array.from({ length: 21 }, (_, i) => i);
  const W = 360;
  const H = 300;
  const x = (i: number) => 20 + i * ((W - 40) / 20);
  const a = (i: number) => H / 2 + Math.sin(i * 0.55) * 90;
  const b = (i: number) => H / 2 - Math.sin(i * 0.55) * 90;
  const path = (f: (i: number) => number) => pts.map((i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${f(i).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-sm" aria-hidden="true">
      <rect width={W} height={H} rx={24} fill="var(--color-brand-50)" />
      {pts.map((i) => (
        <line key={i} x1={x(i)} x2={x(i)} y1={a(i)} y2={b(i)} stroke={i % 2 ? "var(--color-brand-200)" : "#f4b38f"} strokeWidth={3} strokeLinecap="round" />
      ))}
      <path d={path(a)} stroke="var(--color-brand-600)" strokeWidth={4} fill="none" strokeLinejoin="round" />
      <path d={path(b)} stroke="var(--color-brand-900)" strokeWidth={4} fill="none" strokeLinejoin="round" />
    </svg>
  );
}
