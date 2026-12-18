import { describe, expect, it } from "vitest";
import {
  cleanSequence, detectType, extinctionCoefficient, findMotif, findOrfs, findRestrictionSites,
  gcContent, isoelectricPoint, parseFasta, proteinMw, reverseComplement, sixFrameTranslation,
  ssDnaMw, translate,
} from "../sequence";

describe("parsing", () => {
  it("reads multi-record FASTA", () => {
    const r = parseFasta(">a first one\nACGT\nAC GT\n>b\nmkv\n");
    expect(r).toEqual([
      { id: "a", description: "first one", seq: "ACGTACGT" },
      { id: "b", description: "", seq: "MKV" },
    ]);
  });
  it("accepts plain sequence with GenBank numbering", () => {
    expect(parseFasta("1 atgaaa ccc\n61 tga")[0].seq).toBe("ATGAAACCCTGA");
  });
  it("detects sequence type", () => {
    expect(detectType("ACGTTGCA")).toBe("dna");
    expect(detectType("ACGUUGCA")).toBe("rna");
    expect(detectType("MKVLAAGIVGLLLA")).toBe("protein");
  });
});

describe("DNA", () => {
  it("reverse complements with IUPAC codes", () => {
    expect(reverseComplement("ATGCRYN")).toBe("NRYGCAT");
  });
  it("computes GC content", () => {
    expect(gcContent("GGCCAATT")).toBeCloseTo(0.5);
    expect(gcContent("GGNN")).toBe(1);
  });
  it("matches the OligoCalc ssDNA MW formula", () => {
    // 1 each of A,C,G,T: 313.21+289.18+329.21+304.2-61.96
    expect(ssDnaMw("ACGT")).toBeCloseTo(1173.84, 2);
  });
  it("translates with the standard code", () => {
    expect(translate("ATGGCCTAA")).toBe("MA*");
    expect(translate("AUGGCCUAA", 0, true)).toBe("MA");
    expect(sixFrameTranslation("ATGAAATAG")).toHaveLength(6);
  });
  it("finds ORFs on both strands with correct coordinates", () => {
    const orf = "ATG" + "GCT".repeat(10) + "TAA";
    const fwd = findOrfs("CC" + orf + "CC", 10);
    expect(fwd[0]).toMatchObject({ strand: 1, start: 3, end: 38, complete: true });
    const rev = findOrfs("CC" + reverseComplement(orf) + "CC", 10);
    expect(rev[0]).toMatchObject({ strand: -1, start: 3, end: 38, complete: true });
    expect(rev[0].protein).toBe("M" + "A".repeat(10));
  });
  it("finds restriction sites and motifs", () => {
    const hits = findRestrictionSites("AAGAATTCAAGGATCC");
    expect(hits.map((h) => [h.enzyme, h.position])).toEqual([["EcoRI", 3], ["BamHI", 11]]);
    expect(findMotif("AAACGTTT", "CRY")).toEqual([
      { position: 3, strand: -1 }, // ACG matches RYG (reverse complement of CRY)
      { position: 4, strand: 1 },
    ]);
  });
});

describe("protein", () => {
  it("computes MW close to ExPASy ProtParam", () => {
    // Biopython ProteinAnalysis.molecular_weight(): 2140.54
    expect(proteinMw("MKWVTFISLLFLFSSAYS")).toBeCloseTo(2140.54, 1);
  });
  it("gives a sensible pI", () => {
    expect(isoelectricPoint("DDDDEEEE")).toBeLessThan(4);
    expect(isoelectricPoint("KKKKRRRR")).toBeGreaterThan(11);
  });
  it("computes extinction coefficient", () => {
    expect(extinctionCoefficient("WYCC")).toEqual({ reduced: 6990, cystines: 7115 });
  });
  it("cleans input", () => {
    expect(cleanSequence(" ac-gt 12\n")).toBe("ACGT");
  });
});
