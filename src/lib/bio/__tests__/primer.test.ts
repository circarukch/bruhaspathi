import { describe, expect, it } from "vitest";
import { analyzePrimer, designPrimers, threePrimeStability, dimer, findBindingSites, hairpin, inSilicoPcr, meltingTemp } from "../primer";
import { reverseComplement } from "../sequence";
import { DEMO_TEMPLATE } from "../demo";

// Reference values from Primer3 (primer3-py calc_tm, SantaLucia 1998 + SantaLucia salt correction)
const P3: [string, number, number][] = [
  // seq, Tm @ 50 mM Na/1.5 mM Mg/0.6 mM dNTP/50 nM, Tm @ 50 mM Na only/250 nM
  ["AGCGGATAACAATTTCACACAGGA", 60.81, 56.72],
  ["GTAAAACGACGGCCAGT", 54.7, 51.67],
  ["CCAGGGTTTTCCCAGTCACGAC", 63.33, 59.47],
  ["TTTTTTTTTTTTTTTTTTTT", 41.51, 38.08],
  ["GAATTCGAATTC", 30.95, 29.29],
];

describe("melting temperature", () => {
  it.each(P3)("%s agrees with Primer3", (seq, withMg, naOnly) => {
    expect(meltingTemp(seq, { naMm: 50, mgMm: 1.5, dntpMm: 0.6, oligoNm: 50 })).toBeCloseTo(withMg, 0);
    expect(Math.abs(meltingTemp(seq, { naMm: 50, mgMm: 0, dntpMm: 0, oligoNm: 250 }) - naOnly)).toBeLessThan(0.6);
  });
});

describe("3' stability", () => {
  it("sums nearest-neighbour ΔG37 over the last 5 bases", () => {
    // CA + AG + GG + GA stacks at 37 °C
    expect(threePrimeStability("AGCGGATAACAATTTCACACAGGA")).toBeCloseTo(-5.89, 1);
  });
});

describe("secondary structure", () => {
  it("detects a 3' self-dimer", () => {
    // 3' end GAATTC is self-complementary
    const d = dimer("ACTGACTGGAATTC", "ACTGACTGGAATTC");
    expect(d.threePrimeRun).toBeGreaterThanOrEqual(6);
  });
  it("reports little self-complementarity for a poly-A", () => {
    expect(dimer("AAAAAAAAAA", "AAAAAAAAAA").maxRun).toBe(0);
  });
  it("finds hairpins", () => {
    expect(hairpin("GGGGCAAAAGCCCC").stem).toBeGreaterThanOrEqual(4);
    expect(hairpin("AAAAAAAAAAAA").stem).toBe(0);
  });
  it("flags problems in a primer report", () => {
    expect(analyzePrimer("AAAAAAAAAAAAAAAAAAAA").warnings.length).toBeGreaterThan(0);
  });
});

describe("binding and in-silico PCR", () => {
  const template = "TTTT" + "ACGTGACCTGAGCTAGCTGA" + "G".repeat(0) + "CATCGATCGGATCAGTCAGCTAGCATCG" + "TTGCAGGCATGCTAGGCTAA" + "TTTT";
  const fwd = "ACGTGACCTGAGCTAGCTGA";
  const rev = reverseComplement("TTGCAGGCATGCTAGGCTAA");
  it("finds forward and reverse sites", () => {
    expect(findBindingSites(fwd, template)).toEqual([{ strand: 1, start: 5, end: 24, mismatches: 0 }]);
    expect(findBindingSites(rev, template)[0]).toMatchObject({ strand: -1, start: 53, end: 72 });
  });
  it("predicts the product", () => {
    const p = inSilicoPcr(fwd, rev, template);
    expect(p).toHaveLength(1);
    expect(p[0].size).toBe(68);
    expect(p[0].sequence.startsWith(fwd)).toBe(true);
  });
});

describe("primer design", () => {
  it("designs valid pairs on the demo template", () => {
    const r = designPrimers(DEMO_TEMPLATE.seq, { productMin: 150, productMax: 250 });
    expect(r.pairs.length).toBeGreaterThan(0);
    for (const p of r.pairs) {
      expect(p.productSize).toBeGreaterThanOrEqual(150);
      expect(p.productSize).toBeLessThanOrEqual(250);
      expect(Math.abs(p.forward.tm - p.reverse.tm)).toBeLessThanOrEqual(2);
      const pcr = inSilicoPcr(p.forward.seq, p.reverse.seq, DEMO_TEMPLATE.seq);
      expect(pcr[0].size).toBe(p.productSize);
    }
  });
  it("respects a target region", () => {
    const r = designPrimers(DEMO_TEMPLATE.seq, { targetStart: 300, targetEnd: 320, productMin: 100, productMax: 300 });
    for (const p of r.pairs) {
      expect(p.forward.end).toBeLessThan(300);
      expect(p.reverse.start).toBeGreaterThan(320);
    }
  });
});
