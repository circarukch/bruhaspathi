// Relative gene expression from qPCR Ct values.
// Livak & Schmittgen (2001) 2^-ΔΔCt, and Pfaffl (2001) efficiency-corrected ratio.
// With several reference genes the reference term is their geometric mean (Vandesompele 2002).

import { parseCsv } from "./csv";
import { gaussian, linearRegression, mean, mulberry32, sd, welchTTest } from "./stats";

export interface Well {
  sample: string;
  group: string;
  gene: string;
  /** null when the well is "Undetermined" or empty. */
  ct: number | null;
}

const ALIASES = {
  sample: ["sample", "sample name", "samplename", "sample id", "name"],
  gene: ["gene", "target", "target name", "targetname", "detector", "detector name", "assay", "primer"],
  ct: ["ct", "cq", "crt", "cт", "c(t)", "cp", "ct value", "cq value"],
  group: ["group", "condition", "treatment", "biological group", "biogroup", "sample group"],
};

export interface ParseResult {
  wells: Well[];
  warnings: string[];
  hadGroupColumn: boolean;
}

/** Parse a long-format table (one row per well). Instrument preambles are skipped. */
export function parseQpcrTable(text: string): ParseResult {
  const rows = parseCsv(text);
  const warnings: string[] = [];
  const norm = (h: string) => h.toLowerCase().replace(/\s+/g, " ").trim();
  let headerIdx = -1;
  let col = { sample: -1, gene: -1, ct: -1, group: -1 };
  for (let r = 0; r < Math.min(rows.length, 200); r++) {
    const h = rows[r].map(norm);
    const find = (names: string[]) => h.findIndex((x) => names.includes(x));
    const c = { sample: find(ALIASES.sample), gene: find(ALIASES.gene), ct: find(ALIASES.ct), group: find(ALIASES.group) };
    if (c.sample !== -1 && c.gene !== -1 && c.ct !== -1) {
      headerIdx = r;
      col = c;
      break;
    }
  }
  if (headerIdx === -1) {
    return {
      wells: [],
      warnings: ["Could not find a header row with Sample, Gene (or Target) and Ct (or Cq) columns."],
      hadGroupColumn: false,
    };
  }
  const wells: Well[] = [];
  let undetermined = 0;
  for (const row of rows.slice(headerIdx + 1)) {
    const sample = row[col.sample] ?? "";
    const gene = row[col.gene] ?? "";
    if (!sample || !gene) continue;
    const rawCt = (row[col.ct] ?? "").replace(",", ".");
    const ct = /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(rawCt) ? parseFloat(rawCt) : null;
    if (ct === null) undetermined++;
    const group = col.group !== -1 && row[col.group] ? row[col.group] : sample;
    wells.push({ sample, group, gene, ct });
  }
  if (undetermined) warnings.push(`${undetermined} well(s) had no numeric Ct (e.g. "Undetermined") and were excluded.`);
  return { wells, warnings, hadGroupColumn: col.group !== -1 };
}

export interface AnalysisSettings {
  referenceGenes: string[];
  calibratorGroup: string;
  method: "livak" | "pfaffl";
  /** Amplification factor per gene (2 = 100 % efficiency). Used by Pfaffl only. */
  efficiencies: Record<string, number>;
  /** Wells with Ct above this are flagged (and excluded if excludeHighCt). */
  ctCutoff: number;
  excludeHighCt: boolean;
  /** Technical replicate SD above this is flagged. */
  replicateSdLimit: number;
}

export interface ReplicateSummary {
  sample: string;
  group: string;
  gene: string;
  cts: number[];
  meanCt: number;
  sd: number;
  flags: string[];
}

export interface SampleResult {
  sample: string;
  group: string;
  gene: string;
  ctTarget: number;
  ctReference: number; // arithmetic mean of reference Cts
  deltaCt: number;
  deltaDeltaCt: number; // Livak only (for Pfaffl it is -log2 ratio for comparison)
  log2Ratio: number;
  ratio: number;
}

export interface GroupResult {
  group: string;
  gene: string;
  n: number;
  meanLog2: number;
  sdLog2: number;
  fold: number;
  foldLow: number;
  foldHigh: number;
  meanDeltaCt: number;
  p: number | null;
  isCalibrator: boolean;
}

export interface AnalysisResult {
  replicates: ReplicateSummary[];
  samples: SampleResult[];
  groups: GroupResult[];
  targetGenes: string[];
  warnings: string[];
}

export function listGenes(wells: Well[]): string[] {
  return [...new Set(wells.map((w) => w.gene))];
}

export function listGroups(wells: Well[]): string[] {
  return [...new Set(wells.map((w) => w.group))];
}

/** Guess reference genes from common housekeeping names. */
export function guessReferenceGenes(genes: string[]): string[] {
  const hk = /^(gapdh|actb|b-?actin|β-?actin|18s|rn18s|b2m|hprt1?|tbp|ppia|rplp0|ywhaz|ubc|sdha|gusb|pgk1|ef1a|eef1a1|tubb|rpl13a)$/i;
  const found = genes.filter((g) => hk.test(g.replace(/\s/g, "")));
  return found.length ? found : genes.slice(0, 1);
}

export function guessCalibrator(groups: string[]): string {
  const re = /(control|ctrl|untreated|vehicle|mock|wt|wild|baseline|normal|ntc?$|day ?0|0 ?h)/i;
  return groups.find((g) => re.test(g)) ?? groups[0] ?? "";
}

export function analyze(wells: Well[], s: AnalysisSettings): AnalysisResult {
  const warnings: string[] = [];
  const genes = listGenes(wells);
  const refs = s.referenceGenes.filter((g) => genes.includes(g));
  const targets = genes.filter((g) => !refs.includes(g));
  if (refs.length === 0) warnings.push("Choose at least one reference gene.");
  if (targets.length === 0) warnings.push("No target genes left after choosing reference genes.");

  // 1. Collapse technical replicates
  const key = (a: string, b: string) => `${a}\u0000${b}`;
  const bucket = new Map<string, { sample: string; group: string; gene: string; cts: number[]; high: number }>();
  const groupOfSample = new Map<string, string>();
  for (const w of wells) {
    groupOfSample.set(w.sample, w.group);
    const k = key(w.sample, w.gene);
    if (!bucket.has(k)) bucket.set(k, { sample: w.sample, group: w.group, gene: w.gene, cts: [], high: 0 });
    const b = bucket.get(k)!;
    if (w.ct === null) continue;
    if (w.ct > s.ctCutoff) {
      b.high++;
      if (s.excludeHighCt) continue;
    }
    b.cts.push(w.ct);
  }
  const replicates: ReplicateSummary[] = [];
  const meanCt = new Map<string, number>();
  for (const [k, b] of bucket) {
    const flags: string[] = [];
    const m = mean(b.cts);
    const d = sd(b.cts);
    if (b.cts.length === 0) flags.push("no usable Ct");
    if (b.cts.length === 1) flags.push("single replicate");
    if (d > s.replicateSdLimit) flags.push(`replicate SD ${d.toFixed(2)} > ${s.replicateSdLimit}`);
    if (b.high) flags.push(`${b.high} well(s) above Ct ${s.ctCutoff}${s.excludeHighCt ? " excluded" : ""}`);
    replicates.push({ sample: b.sample, group: b.group, gene: b.gene, cts: b.cts, meanCt: m, sd: d, flags });
    if (b.cts.length) meanCt.set(k, m);
  }

  const E = (g: string) => (s.method === "pfaffl" ? s.efficiencies[g] ?? 2 : 2);
  const samples = [...groupOfSample.keys()];
  const calSamples = samples.filter((x) => groupOfSample.get(x) === s.calibratorGroup);
  if (calSamples.length === 0) warnings.push(`Calibrator group "${s.calibratorGroup}" has no samples.`);

  // Calibrator mean Ct per gene (over biological replicates that have both target and references)
  const calMean = (gene: string) => mean(calSamples.map((x) => meanCt.get(key(x, gene))).filter((v): v is number => v !== undefined));

  const results: SampleResult[] = [];
  for (const gene of targets) {
    const calT = calMean(gene);
    const calR = refs.map(calMean);
    for (const sample of samples) {
      const ctT = meanCt.get(key(sample, gene));
      const ctRs = refs.map((r) => meanCt.get(key(sample, r)));
      if (ctT === undefined || ctRs.some((v) => v === undefined) || !isFinite(calT) || calR.some((v) => !isFinite(v))) continue;
      const ctRef = mean(ctRs as number[]);
      const targetTerm = (calT - ctT) * Math.log2(E(gene));
      const refTerm = mean(refs.map((r, i) => (calR[i] - (ctRs[i] as number)) * Math.log2(E(r))));
      const log2Ratio = targetTerm - refTerm;
      results.push({
        sample, group: groupOfSample.get(sample)!, gene,
        ctTarget: ctT, ctReference: ctRef, deltaCt: ctT - ctRef,
        deltaDeltaCt: -log2Ratio, log2Ratio, ratio: Math.pow(2, log2Ratio),
      });
    }
  }

  // 3. Summarise per group, test against calibrator
  const groupNames = [...new Set(samples.map((x) => groupOfSample.get(x)!))];
  const groups: GroupResult[] = [];
  for (const gene of targets) {
    const cal = results.filter((r) => r.gene === gene && r.group === s.calibratorGroup).map((r) => r.log2Ratio);
    for (const group of groupNames) {
      const rs = results.filter((r) => r.gene === gene && r.group === group);
      if (!rs.length) continue;
      const vals = rs.map((r) => r.log2Ratio);
      const m = mean(vals);
      const d = sd(vals);
      const isCal = group === s.calibratorGroup;
      const test = isCal ? null : welchTTest(vals, cal);
      groups.push({
        group, gene, n: vals.length, meanLog2: m, sdLog2: d,
        fold: Math.pow(2, m),
        foldLow: isFinite(d) ? Math.pow(2, m - d) : NaN,
        foldHigh: isFinite(d) ? Math.pow(2, m + d) : NaN,
        meanDeltaCt: mean(rs.map((r) => r.deltaCt)),
        p: test ? test.p : null,
        isCalibrator: isCal,
      });
    }
  }
  if (groups.some((g) => g.n < 3)) warnings.push("Some groups have fewer than 3 biological replicates; p-values are unreliable or missing.");
  const flagged = replicates.filter((r) => r.flags.length && !(r.flags.length === 1 && r.flags[0] === "single replicate")).length;
  if (flagged) warnings.push(`${flagged} sample/gene combination(s) have quality flags. See the replicate table.`);
  return { replicates, samples: results, groups, targetGenes: targets, warnings };
}

export interface StandardCurve {
  slope: number;
  intercept: number;
  r2: number;
  amplificationFactor: number; // E, 2 = perfect doubling
  efficiencyPct: number;
}

/** Efficiency from a dilution series: Ct vs log10(quantity). */
export function standardCurve(points: { quantity: number; ct: number }[]): StandardCurve | null {
  const ok = points.filter((p) => p.quantity > 0 && isFinite(p.ct));
  if (new Set(ok.map((p) => p.quantity)).size < 3) return null;
  const { slope, intercept, r2 } = linearRegression(ok.map((p) => Math.log10(p.quantity)), ok.map((p) => p.ct));
  const E = Math.pow(10, -1 / slope);
  return { slope, intercept, r2, amplificationFactor: E, efficiencyPct: (E - 1) * 100 };
}

export interface SimulationSettings {
  referenceGene: string;
  targets: { gene: string; foldChange: number; baseCt: number; efficiencyPct: number }[];
  referenceBaseCt: number;
  referenceEfficiencyPct: number;
  controlGroup: string;
  treatedGroup: string;
  bioReps: number;
  techReps: number;
  bioSd: number; // Ct units
  techSd: number; // Ct units
  seed: number;
}

export const DEFAULT_SIMULATION: SimulationSettings = {
  referenceGene: "GAPDH",
  targets: [
    { gene: "IL6", foldChange: 4, baseCt: 27, efficiencyPct: 100 },
    { gene: "TNF", foldChange: 0.5, baseCt: 25, efficiencyPct: 100 },
  ],
  referenceBaseCt: 18,
  referenceEfficiencyPct: 100,
  controlGroup: "Control",
  treatedGroup: "Treated",
  bioReps: 3,
  techReps: 3,
  bioSd: 0.3,
  techSd: 0.15,
  seed: 42,
};

/** Generate a synthetic Ct dataset with a known true fold change, for teaching. */
export function simulate(p: SimulationSettings): Well[] {
  const rand = mulberry32(p.seed);
  const wells: Well[] = [];
  const genes = [
    { gene: p.referenceGene, fold: 1, baseCt: p.referenceBaseCt, eff: p.referenceEfficiencyPct },
    ...p.targets.map((t) => ({ gene: t.gene, fold: t.foldChange, baseCt: t.baseCt, eff: t.efficiencyPct })),
  ];
  for (const group of [p.controlGroup, p.treatedGroup]) {
    for (let b = 1; b <= p.bioReps; b++) {
      const sample = `${group}_${b}`;
      // Per-sample input amount varies; it shifts every gene equally (what normalisation removes)
      const loading = gaussian(rand, 0, p.bioSd);
      for (const g of genes) {
        const E = 1 + g.eff / 100;
        const fold = group === p.treatedGroup ? g.fold : 1;
        const bio = gaussian(rand, 0, p.bioSd / 2);
        const trueCt = g.baseCt + loading + bio - Math.log(fold) / Math.log(E);
        for (let t = 0; t < p.techReps; t++) {
          const ct = trueCt + gaussian(rand, 0, p.techSd);
          wells.push({ sample, group, gene: g.gene, ct: Math.round(ct * 100) / 100 });
        }
      }
    }
  }
  return wells;
}

export function wellsToCsv(wells: Well[]): string {
  return ["Sample,Group,Gene,Ct", ...wells.map((w) => `${w.sample},${w.group},${w.gene},${w.ct ?? "Undetermined"}`)].join("\n");
}
