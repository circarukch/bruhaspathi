// PCR primer analysis and design.
// Tm: SantaLucia (1998) unified nearest-neighbour parameters with SantaLucia salt
// correction on entropy and von Ahsen et al. (2001) Mg2+/dNTP sodium equivalence.
// These are the same models Primer3 uses by default, so results should agree closely.

import { cleanSequence, gcContent, reverseComplement } from "./sequence";

const NN: Record<string, [number, number]> = {
  // [dH kcal/mol, dS cal/(K·mol)]
  AA: [-7.9, -22.2], TT: [-7.9, -22.2],
  AT: [-7.2, -20.4],
  TA: [-7.2, -21.3],
  CA: [-8.5, -22.7], TG: [-8.5, -22.7],
  GT: [-8.4, -22.4], AC: [-8.4, -22.4],
  CT: [-7.8, -21.0], AG: [-7.8, -21.0],
  GA: [-8.2, -22.2], TC: [-8.2, -22.2],
  CG: [-10.6, -27.2],
  GC: [-9.8, -24.4],
  GG: [-8.0, -19.9], CC: [-8.0, -19.9],
};
const INIT_GC: [number, number] = [0.1, -2.8];
const INIT_AT: [number, number] = [2.3, 4.1];
const SYMMETRY_DS = -1.4;
const R = 1.9872; // cal/(K·mol)

export interface Conditions {
  /** Monovalent cation (Na+/K+), mM. */
  naMm: number;
  /** Mg2+, mM. */
  mgMm: number;
  /** Total dNTP, mM. */
  dntpMm: number;
  /** Primer (oligo) concentration, nM. */
  oligoNm: number;
}

export const DEFAULT_CONDITIONS: Conditions = { naMm: 50, mgMm: 1.5, dntpMm: 0.6, oligoNm: 250 };

export function sodiumEquivalentM(c: Conditions): number {
  const free = Math.max(0, c.mgMm - c.dntpMm);
  return (c.naMm + 120 * Math.sqrt(free)) / 1000;
}

export function isSelfComplementary(seq: string): boolean {
  return seq === reverseComplement(seq);
}

export interface Thermo {
  dH: number; // kcal/mol
  dS: number; // cal/(K·mol), salt corrected
}

export function nearestNeighbor(seq: string, c: Conditions = DEFAULT_CONDITIONS): Thermo {
  const s = cleanSequence(seq).replace(/U/g, "T");
  let dH = 0;
  let dS = 0;
  for (const end of [s[0], s[s.length - 1]]) {
    const [h, e] = end === "G" || end === "C" ? INIT_GC : INIT_AT;
    dH += h;
    dS += e;
  }
  for (let i = 0; i < s.length - 1; i++) {
    const p = NN[s.slice(i, i + 2)];
    if (!p) continue; // ambiguous bases contribute nothing
    dH += p[0];
    dS += p[1];
  }
  if (isSelfComplementary(s)) dS += SYMMETRY_DS;
  dS += 0.368 * (s.length - 1) * Math.log(sodiumEquivalentM(c));
  return { dH, dS };
}

/** Melting temperature (°C), nearest-neighbour model. */
export function meltingTemp(seq: string, c: Conditions = DEFAULT_CONDITIONS): number {
  const s = cleanSequence(seq);
  if (s.length < 2) return NaN;
  const { dH, dS } = nearestNeighbor(s, c);
  const ct = c.oligoNm * 1e-9;
  const x = isSelfComplementary(s) ? ct : ct / 4;
  return (dH * 1000) / (dS + R * Math.log(x)) - 273.15;
}

/** Basic (Wallace / Marmur) Tm, shown for teaching comparison. */
export function basicTm(seq: string): number {
  const s = cleanSequence(seq);
  const gc = (s.match(/[GC]/g) ?? []).length;
  const at = (s.match(/[AT]/g) ?? []).length;
  if (s.length < 14) return 2 * at + 4 * gc;
  return 64.9 + (41 * (gc - 16.4)) / (gc + at);
}

/** 3'-end stability: ΔG at 37 °C (kcal/mol) of the nearest-neighbour stacks in the last 5 bases
 *  (no initiation term, 1 M NaCl), as Primer3 reports it. More negative = stickier 3' end. */
export function threePrimeStability(seq: string): number {
  const tail = cleanSequence(seq).slice(-5);
  let dG = 0;
  for (let i = 0; i < tail.length - 1; i++) {
    const p = NN[tail.slice(i, i + 2)];
    if (p) dG += p[0] - (310.15 * p[1]) / 1000;
  }
  return dG;
}

const PAIRS: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
const pairs = (a: string, b: string) => PAIRS[a] === b;

export interface DimerResult {
  /** Longest run of contiguous Watson-Crick pairs in any alignment. */
  maxRun: number;
  /** Longest contiguous run that includes the 3'-terminal base of either strand. */
  threePrimeRun: number;
  /** A text picture of the worst alignment, for display. */
  picture: string;
}

/**
 * Score how two primers (or one primer with itself) can anneal antiparallel.
 * Strand a is written 5'→3', strand b is written 3'→5' under it at each offset.
 */
export function dimer(aSeq: string, bSeq: string): DimerResult {
  const a = cleanSequence(aSeq);
  const b = cleanSequence(bSeq).split("").reverse().join(""); // b now 3'→5'
  let maxRunAll = 0;
  let threeAll = 0;
  let bestScore = -1;
  let picture = "";
  for (let shift = -(b.length - 1); shift <= a.length - 1; shift++) {
    let run = 0;
    let maxRun = 0;
    for (let i = Math.max(0, shift); i < Math.min(a.length, shift + b.length); i++) {
      run = pairs(a[i], b[i - shift]) ? run + 1 : 0;
      maxRun = Math.max(maxRun, run);
    }
    const three = threePrimeRunAt(a, b, shift);
    maxRunAll = Math.max(maxRunAll, maxRun);
    threeAll = Math.max(threeAll, three);
    const score = maxRun + 2 * three;
    if (score > bestScore) {
      bestScore = score;
      picture = drawAlignment(a, b, shift);
    }
  }
  return { maxRun: maxRunAll, threePrimeRun: threeAll, picture };
}

/** Contiguous pairs ending exactly at the 3'-terminal base of a or of b for this shift. */
function threePrimeRunAt(a: string, b: string, shift: number): number {
  let best = 0;
  // 3' end of a: index a.length-1, paired with b[a.length-1-shift]
  let i = a.length - 1;
  let j = i - shift;
  let run = 0;
  while (i >= 0 && j >= 0 && j < b.length && pairs(a[i], b[j])) {
    run++;
    i--;
    j--;
  }
  best = Math.max(best, run);
  // 3' end of b: index 0 in reversed b, paired with a[shift]
  i = shift;
  j = 0;
  run = 0;
  while (i >= 0 && i < a.length && j < b.length && pairs(a[i], b[j])) {
    run++;
    i++;
    j++;
  }
  return Math.max(best, run);
}

function drawAlignment(a: string, b: string, shift: number): string {
  const offA = Math.max(0, -shift);
  const offB = Math.max(0, shift);
  const top = " ".repeat(offA) + a;
  const bottom = " ".repeat(offB) + b;
  let mid = "";
  for (let k = 0; k < Math.max(top.length, bottom.length); k++) {
    mid += top[k] && bottom[k] && pairs(top[k], bottom[k]) ? "|" : " ";
  }
  return `5' ${top} 3'\n   ${mid}\n3' ${bottom} 5'`;
}

export interface HairpinResult {
  stem: number;
  loop: number;
}

/** Longest perfect stem (≥ 3 nt loop) a single primer can fold into. */
export function hairpin(seq: string, minLoop = 3): HairpinResult {
  const s = cleanSequence(seq);
  let best: HairpinResult = { stem: 0, loop: 0 };
  for (let i = 0; i < s.length; i++) {
    for (let j = s.length - 1; j > i + minLoop; j--) {
      let k = 0;
      while (i + k < j - k - minLoop && pairs(s[i + k], s[j - k])) k++;
      if (k > best.stem) best = { stem: k, loop: j - i - 2 * k + 1 };
    }
  }
  return best;
}

export function longestRun(seq: string): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < seq.length; i++) {
    run = i > 0 && seq[i] === seq[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

export function longestDinucleotideRepeat(seq: string): number {
  let best = 0;
  for (let start = 0; start < 2; start++) {
    let run = 1;
    for (let i = start + 2; i + 1 < seq.length; i += 2) {
      if (seq.slice(i, i + 2) === seq.slice(i - 2, i) && seq[i] !== seq[i + 1]) {
        run++;
        best = Math.max(best, run);
      } else run = 1;
    }
  }
  return best;
}

export interface PrimerReport {
  seq: string;
  length: number;
  tm: number;
  basicTm: number;
  gc: number;
  gcClamp: number; // G/C among last 5 bases
  threePrimeDg: number;
  selfDimer: DimerResult;
  hairpin: HairpinResult;
  maxRun: number;
  dinucRepeat: number;
  warnings: string[];
}

export function analyzePrimer(seq: string, c: Conditions = DEFAULT_CONDITIONS): PrimerReport {
  const s = cleanSequence(seq);
  const tm = meltingTemp(s, c);
  const gc = gcContent(s);
  const last5 = s.slice(-5);
  const gcClamp = (last5.match(/[GC]/g) ?? []).length;
  const self = dimer(s, s);
  const hp = hairpin(s);
  const maxRun = longestRun(s);
  const dinuc = longestDinucleotideRepeat(s);
  const dg3 = threePrimeStability(s);
  const warnings: string[] = [];
  if (/[^ACGT]/.test(s)) warnings.push("Contains non-ACGT bases; Tm ignores them.");
  if (s.length < 18) warnings.push("Shorter than 18 nt: may lack specificity.");
  if (s.length > 30) warnings.push("Longer than 30 nt.");
  if (gc < 0.4 || gc > 0.6) warnings.push(`GC content ${(gc * 100).toFixed(0)}% is outside 40–60%.`);
  if (tm < 52 || tm > 65) warnings.push(`Tm ${tm.toFixed(1)} °C is outside the usual 52–65 °C range.`);
  if (gcClamp === 0) warnings.push("No G or C in the last 5 bases (weak 3' clamp).");
  if (gcClamp > 3) warnings.push("More than 3 G/C in the last 5 bases (3' end may prime non-specifically).");
  if (maxRun >= 5) warnings.push(`Run of ${maxRun} identical bases.`);
  if (dinuc >= 5) warnings.push(`Dinucleotide repeat ×${dinuc}.`);
  if (self.threePrimeRun >= 4) warnings.push(`Self-dimer: ${self.threePrimeRun} bp complementary at the 3' end.`);
  else if (self.maxRun >= 6) warnings.push(`Self-dimer: ${self.maxRun} bp contiguous complementarity.`);
  if (dg3 < -9) warnings.push(`3' end is very stable (ΔG ${dg3.toFixed(1)} kcal/mol): risk of mispriming.`);
  if (hp.stem >= 4) warnings.push(`Possible hairpin with a ${hp.stem} bp stem.`);
  return {
    seq: s, length: s.length, tm, basicTm: basicTm(s), gc, gcClamp, threePrimeDg: dg3,
    selfDimer: self, hairpin: hp, maxRun, dinucRepeat: dinuc, warnings,
  };
}

export interface BindingSite {
  strand: 1 | -1;
  /** 1-based position on the template's top strand of the primer's 5'-most base footprint start. */
  start: number;
  end: number;
  mismatches: number;
}

/** Find where a primer anneals on a template (both strands), allowing a few mismatches
 *  but requiring the last 3 bases at the 3' end to match exactly. */
export function findBindingSites(primer: string, template: string, maxMismatches = 2): BindingSite[] {
  const p = cleanSequence(primer);
  const t = cleanSequence(template).replace(/U/g, "T");
  const out: BindingSite[] = [];
  const L = p.length;
  if (L === 0 || L > t.length) return out;
  const rc = reverseComplement(p);
  for (let i = 0; i + L <= t.length; i++) {
    // Forward primer: identical to top strand, 3' end at i+L-1
    let mm = 0;
    let ok = true;
    for (let k = 0; k < L && ok; k++) {
      if (t[i + k] !== p[k]) {
        if (k >= L - 3) ok = false;
        else if (++mm > maxMismatches) ok = false;
      }
    }
    if (ok) out.push({ strand: 1, start: i + 1, end: i + L, mismatches: mm });
    // Reverse primer: its reverse complement matches top strand; 3' end of primer is at i
    mm = 0;
    ok = true;
    for (let k = 0; k < L && ok; k++) {
      if (t[i + k] !== rc[k]) {
        if (k < 3) ok = false;
        else if (++mm > maxMismatches) ok = false;
      }
    }
    if (ok) out.push({ strand: -1, start: i + 1, end: i + L, mismatches: mm });
  }
  return out;
}

export interface PcrProduct {
  forwardSite: BindingSite;
  reverseSite: BindingSite;
  size: number;
  sequence: string;
}

/** In-silico PCR: every forward-site / reverse-site combination that would give a product. */
export function inSilicoPcr(fwd: string, rev: string, template: string, maxSize = 5000): PcrProduct[] {
  const t = cleanSequence(template).replace(/U/g, "T");
  const sites = [...findBindingSites(fwd, t), ...findBindingSites(rev, t)];
  const forwardSites = sites.filter((s) => s.strand === 1);
  const reverseSites = sites.filter((s) => s.strand === -1);
  const products: PcrProduct[] = [];
  for (const f of forwardSites) {
    for (const r of reverseSites) {
      const size = r.end - f.start + 1;
      if (r.end > f.end && size <= maxSize) {
        products.push({ forwardSite: f, reverseSite: r, size, sequence: t.slice(f.start - 1, r.end) });
      }
    }
  }
  return products.sort((a, b) => a.size - b.size);
}

export interface DesignSettings {
  lengthMin: number;
  lengthOpt: number;
  lengthMax: number;
  tmMin: number;
  tmOpt: number;
  tmMax: number;
  gcMin: number; // percent
  gcMax: number;
  maxTmDiff: number;
  productMin: number;
  productMax: number;
  /** Optional 1-based inclusive region the product must contain. */
  targetStart?: number;
  targetEnd?: number;
  conditions: Conditions;
  maxPairs: number;
}

export const DEFAULT_DESIGN: DesignSettings = {
  lengthMin: 18, lengthOpt: 20, lengthMax: 25,
  tmMin: 57, tmOpt: 60, tmMax: 63,
  gcMin: 40, gcMax: 60,
  maxTmDiff: 2,
  productMin: 100, productMax: 300,
  conditions: DEFAULT_CONDITIONS,
  maxPairs: 5,
};

export interface Candidate {
  seq: string;
  /** 1-based inclusive footprint on the top strand. */
  start: number;
  end: number;
  strand: 1 | -1;
  tm: number;
  gc: number;
  penalty: number;
  selfDimer: DimerResult;
  hairpin: HairpinResult;
}

export interface PrimerPair {
  forward: Candidate;
  reverse: Candidate;
  productSize: number;
  crossDimer: DimerResult;
  penalty: number;
  product: string;
}

export interface DesignResult {
  pairs: PrimerPair[];
  forwardConsidered: number;
  reverseConsidered: number;
  notes: string[];
}

function scoreCandidate(seq: string, d: DesignSettings): Omit<Candidate, "start" | "end" | "strand"> | null {
  if (/[^ACGT]/.test(seq)) return null;
  const gc = gcContent(seq) * 100;
  if (gc < d.gcMin || gc > d.gcMax) return null;
  const tm = meltingTemp(seq, d.conditions);
  if (tm < d.tmMin || tm > d.tmMax) return null;
  const last5 = seq.slice(-5);
  const clamp = (last5.match(/[GC]/g) ?? []).length;
  if (clamp === 0 || clamp > 3) return null;
  if (longestRun(seq) >= 5 || longestDinucleotideRepeat(seq) >= 5) return null;
  const self = dimer(seq, seq);
  if (self.threePrimeRun >= 4 || self.maxRun >= 8) return null;
  const hp = hairpin(seq);
  if (hp.stem >= 5) return null;
  const penalty =
    Math.abs(tm - d.tmOpt) +
    0.5 * Math.abs(seq.length - d.lengthOpt) +
    0.05 * Math.abs(gc - 50) +
    0.5 * Math.max(0, self.maxRun - 3) +
    1.0 * Math.max(0, self.threePrimeRun - 1) +
    0.5 * Math.max(0, hp.stem - 2) +
    (clamp >= 1 && clamp <= 2 ? 0 : 0.5);
  return { seq, tm, gc, penalty, selfDimer: self, hairpin: hp };
}

/** Enumerate, filter and rank primer pairs on a template. */
export function designPrimers(template: string, settings: Partial<DesignSettings> = {}): DesignResult {
  const d = { ...DEFAULT_DESIGN, ...settings, conditions: { ...DEFAULT_CONDITIONS, ...settings.conditions } };
  const t = cleanSequence(template).replace(/U/g, "T");
  const n = t.length;
  const notes: string[] = [];
  if (n < d.productMin) {
    return { pairs: [], forwardConsidered: 0, reverseConsidered: 0, notes: ["Template is shorter than the minimum product size."] };
  }
  const hasTarget = d.targetStart !== undefined && d.targetEnd !== undefined && d.targetEnd >= d.targetStart;

  const fwd: Candidate[] = [];
  const rev: Candidate[] = [];
  for (let L = d.lengthMin; L <= d.lengthMax; L++) {
    for (let i = 0; i + L <= n; i++) {
      const start = i + 1;
      const end = i + L;
      // Forward primer must end before the target region starts
      if (!hasTarget || end < d.targetStart!) {
        const c = scoreCandidate(t.slice(i, i + L), d);
        if (c) fwd.push({ ...c, start, end, strand: 1 });
      }
      if (!hasTarget || start > d.targetEnd!) {
        const c = scoreCandidate(reverseComplement(t.slice(i, i + L)), d);
        if (c) rev.push({ ...c, start, end, strand: -1 });
      }
    }
  }
  fwd.sort((a, b) => a.penalty - b.penalty);
  rev.sort((a, b) => a.penalty - b.penalty);
  // Keep the pairing step tractable on long templates
  const F = fwd.slice(0, 400);
  const Rv = rev.slice(0, 400);

  const pairsOut: PrimerPair[] = [];
  for (const f of F) {
    for (const r of Rv) {
      const size = r.end - f.start + 1;
      if (size < d.productMin || size > d.productMax) continue;
      if (r.start <= f.end) continue;
      if (Math.abs(f.tm - r.tm) > d.maxTmDiff) continue;
      const cross = dimer(f.seq, r.seq);
      if (cross.threePrimeRun >= 4 || cross.maxRun >= 8) continue;
      const penalty =
        f.penalty + r.penalty + Math.abs(f.tm - r.tm) +
        0.5 * Math.max(0, cross.maxRun - 3) + Math.max(0, cross.threePrimeRun - 1);
      pairsOut.push({ forward: f, reverse: r, productSize: size, crossDimer: cross, penalty, product: t.slice(f.start - 1, r.end) });
    }
  }
  pairsOut.sort((a, b) => a.penalty - b.penalty);

  // Prefer diverse results: skip pairs that reuse an already chosen primer
  const chosen: PrimerPair[] = [];
  const usedF = new Set<string>();
  const usedR = new Set<string>();
  for (const p of pairsOut) {
    if (usedF.has(p.forward.seq) || usedR.has(p.reverse.seq)) continue;
    // Off-target check: each primer should bind the template once
    const products = inSilicoPcr(p.forward.seq, p.reverse.seq, t, d.productMax * 4);
    if (products.length > 1) continue;
    chosen.push(p);
    usedF.add(p.forward.seq);
    usedR.add(p.reverse.seq);
    if (chosen.length >= d.maxPairs) break;
  }
  if (chosen.length === 0) {
    notes.push("No pair met every rule. Try widening the Tm, GC or product-size ranges.");
  }
  return { pairs: chosen, forwardConsidered: fwd.length, reverseConsidered: rev.length, notes };
}
