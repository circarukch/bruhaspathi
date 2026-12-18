import type { Metadata } from "next";

export const metadata: Metadata = { title: "About and methods" };

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 text-[15px] leading-relaxed">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-full.webp" alt="Bruhaspathi Institute of Biosciences logo" width={516} height={520} className="mb-6 w-48" />
      <h1 className="text-3xl font-semibold tracking-tight">About Bruhaspathi Institute of Biosciences</h1>
      <p className="mt-1 text-sm tracking-[0.14em] text-tagline uppercase">Inspire · Inquire · Innovate</p>
      <p className="mt-3 text-muted">
        Bruhaspathi Institute of Biosciences builds practical life-science software for hospital and private laboratories, clinicians, researchers
        and students, together with live classes that teach the science behind it.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Methods and references</h2>
      <h3 className="mt-4 font-semibold">Sequence toolkit</h3>
      <ul className="mt-1 list-disc pl-5 text-sm text-muted">
        <li>Translation uses the standard genetic code (NCBI table 1). ORFs start at ATG and end at the first in-frame stop.</li>
        <li>Nucleic-acid molecular weights use the OligoCalc formulas (Kibbe 2007).</li>
        <li>Protein molecular weight uses average residue masses (ExPASy ProtParam); pI uses the EMBOSS pKa set; extinction coefficients follow Pace et al. (1995).</li>
      </ul>
      <h3 className="mt-4 font-semibold">PCR primer designer</h3>
      <ul className="mt-1 list-disc pl-5 text-sm text-muted">
        <li>Melting temperature: SantaLucia (1998) unified nearest-neighbour parameters, SantaLucia salt correction, and von Ahsen et al. (2001) Mg²⁺/dNTP sodium equivalence. Tested against Primer3 to within 0.5 °C.</li>
        <li>Dimer and hairpin checks count contiguous Watson–Crick pairs; they are screening heuristics, not full secondary-structure folding.</li>
        <li>In-silico PCR allows up to two mismatches but requires the last three 3′ bases to match.</li>
      </ul>
      <h3 className="mt-4 font-semibold">qPCR expression calculator</h3>
      <ul className="mt-1 list-disc pl-5 text-sm text-muted">
        <li>Livak and Schmittgen (2001) 2<sup>−ΔΔCt</sup>; Pfaffl (2001) efficiency-corrected ratio; several reference genes combined by geometric mean (Vandesompele et al. 2002).</li>
        <li>Group comparisons use Welch&apos;s t-test on log₂ relative quantities, with no multiple-comparison correction.</li>
        <li>Efficiency from a standard curve: E = 10<sup>−1/slope</sup>.</li>
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Intended use</h2>
      <p className="mt-2 text-sm text-muted">
        These tools are for research and education. They are not medical devices and must not be used on their own to
        diagnose, treat or manage any patient. A qualified person should check every result before it informs a decision.
      </p>
    </article>
  );
}
