import { describe, expect, it } from "vitest";
import { analyze, parseQpcrTable, simulate, standardCurve, DEFAULT_SIMULATION, type AnalysisSettings, type Well } from "../qpcr";
import { tTwoSidedP, welchTTest } from "../stats";

const base: AnalysisSettings = {
  referenceGenes: ["GAPDH"], calibratorGroup: "Control", method: "livak",
  efficiencies: {}, ctCutoff: 35, excludeHighCt: true, replicateSdLimit: 0.5,
};

function w(sample: string, group: string, gene: string, ...cts: number[]): Well[] {
  return cts.map((ct) => ({ sample, group, gene, ct }));
}

describe("parsing", () => {
  it("skips instrument preamble and reads aliases", () => {
    const text = `* Block Type = 96\n* Chemistry = SYBR\n\nWell,Sample Name,Target Name,CT\nA1,S1,GAPDH,18.1\nA2,S1,GAPDH,Undetermined\nA3,S1,IL6,"25,2"\n`;
    const r = parseQpcrTable(text);
    expect(r.wells).toEqual([
      { sample: "S1", group: "S1", gene: "GAPDH", ct: 18.1 },
      { sample: "S1", group: "S1", gene: "GAPDH", ct: null },
      { sample: "S1", group: "S1", gene: "IL6", ct: 25.2 },
    ]);
    expect(r.warnings[0]).toMatch(/1 well/);
  });
});

describe("Livak 2^-ΔΔCt", () => {
  const wells = [
    ...w("C1", "Control", "GAPDH", 18, 18), ...w("C1", "Control", "IL6", 25, 25),
    ...w("C2", "Control", "GAPDH", 18.2, 18.2), ...w("C2", "Control", "IL6", 25.2, 25.2),
    ...w("T1", "Treated", "GAPDH", 18, 18), ...w("T1", "Treated", "IL6", 23, 23),
    ...w("T2", "Treated", "GAPDH", 18.2, 18.2), ...w("T2", "Treated", "IL6", 23.2, 23.2),
  ];
  it("gives 4-fold for a 2-cycle shift", () => {
    const r = analyze(wells, base);
    const t = r.groups.find((g) => g.group === "Treated")!;
    expect(t.fold).toBeCloseTo(4, 6);
    expect(r.groups.find((g) => g.group === "Control")!.fold).toBeCloseTo(1, 6);
    expect(r.samples.find((s) => s.sample === "T1")!.deltaCt).toBeCloseTo(5);
  });
  it("Pfaffl with E=2 equals Livak, and efficiency changes the ratio", () => {
    const p2 = analyze(wells, { ...base, method: "pfaffl", efficiencies: { GAPDH: 2, IL6: 2 } });
    expect(p2.groups.find((g) => g.group === "Treated")!.fold).toBeCloseTo(4, 6);
    const p19 = analyze(wells, { ...base, method: "pfaffl", efficiencies: { GAPDH: 2, IL6: 1.9 } });
    expect(p19.groups.find((g) => g.group === "Treated")!.fold).toBeCloseTo(1.9 ** 2, 6);
  });
  it("flags noisy replicates", () => {
    const r = analyze([...wells, ...w("T3", "Treated", "GAPDH", 18, 19.5), ...w("T3", "Treated", "IL6", 23, 23)], base);
    expect(r.replicates.find((x) => x.sample === "T3" && x.gene === "GAPDH")!.flags.join()).toMatch(/SD/);
  });
});

describe("statistics", () => {
  it("t distribution p-values", () => {
    expect(tTwoSidedP(2.228, 10)).toBeCloseTo(0.05, 3);
    expect(tTwoSidedP(0, 5)).toBeCloseTo(1, 6);
  });
  it("Welch test matches a known example", () => {
    // R: t.test(c(1,2,3,4,5), c(2,4,6,8,10)) -> t = -1.8974, df = 5.882, p = 0.1077
    const r = welchTTest([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])!;
    expect(r.t).toBeCloseTo(-1.8974, 3);
    expect(r.df).toBeCloseTo(5.882, 2);
    expect(r.p).toBeCloseTo(0.1077, 3);
  });
});

describe("standard curve and simulation", () => {
  it("computes 100% efficiency for a perfect slope", () => {
    const slope = -1 / Math.log10(2);
    const pts = [1, 10, 100, 1000].map((q) => ({ quantity: q, ct: 30 + slope * Math.log10(q) }));
    const sc = standardCurve(pts)!;
    expect(sc.efficiencyPct).toBeCloseTo(100, 6);
    expect(sc.r2).toBeCloseTo(1, 9);
  });
  it("recovers the simulated fold change", () => {
    const wells = simulate({ ...DEFAULT_SIMULATION, bioReps: 30, seed: 7 });
    const r = analyze(wells, base);
    const il6 = r.groups.find((g) => g.gene === "IL6" && g.group === "Treated")!;
    const tnf = r.groups.find((g) => g.gene === "TNF" && g.group === "Treated")!;
    expect(il6.fold).toBeGreaterThan(3.2);
    expect(il6.fold).toBeLessThan(5);
    expect(tnf.fold).toBeGreaterThan(0.4);
    expect(tnf.fold).toBeLessThan(0.62);
    expect(il6.p).toBeLessThan(0.001);
  });
});
