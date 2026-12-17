// Core sequence utilities. Pure functions, no I/O: everything runs in the browser.

export type SeqType = "dna" | "rna" | "protein";

export interface SeqRecord {
  id: string;
  description: string;
  seq: string;
}

/** Parse FASTA text. Plain text without a ">" header becomes one record. */
export function parseFasta(text: string): SeqRecord[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const records: SeqRecord[] = [];
  let current: SeqRecord | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith(";")) continue;
    if (line.startsWith(">")) {
      const header = line.slice(1).trim();
      const space = header.search(/\s/);
      current = {
        id: space === -1 ? header : header.slice(0, space),
        description: space === -1 ? "" : header.slice(space + 1).trim(),
        seq: "",
      };
      records.push(current);
    } else {
      if (!current) {
        current = { id: "sequence_1", description: "", seq: "" };
        records.push(current);
      }
      current.seq += cleanSequence(line);
    }
  }
  return records.filter((r) => r.seq.length > 0);
}

/** Uppercase and strip whitespace, digits and gaps (GenBank-style numbering is tolerated). */
export function cleanSequence(s: string): string {
  return s.toUpperCase().replace(/[^A-Z*]/g, "");
}

const DNA_CHARS = /^[ACGTNRYSWKMBDHV]*$/;
const RNA_CHARS = /^[ACGUNRYSWKMBDHV]*$/;

export function detectType(seq: string): SeqType {
  const s = cleanSequence(seq);
  if (!s) return "dna";
  const acgtn = (s.match(/[ACGTUN]/g) ?? []).length;
  if (acgtn / s.length >= 0.9) {
    if (s.includes("U") && !s.includes("T")) return "rna";
    if (DNA_CHARS.test(s)) return "dna";
    if (RNA_CHARS.test(s)) return "rna";
  }
  return "protein";
}

const COMPLEMENT: Record<string, string> = {
  A: "T", T: "A", U: "A", G: "C", C: "G", N: "N",
  R: "Y", Y: "R", S: "S", W: "W", K: "M", M: "K",
  B: "V", V: "B", D: "H", H: "D",
};

export function complement(seq: string, rna = false): string {
  let out = "";
  for (const c of seq) {
    const comp = COMPLEMENT[c] ?? "N";
    out += rna && comp === "T" ? "U" : comp;
  }
  return out;
}

export function reverse(seq: string): string {
  return seq.split("").reverse().join("");
}

export function reverseComplement(seq: string, rna = false): string {
  return reverse(complement(seq, rna));
}

export function transcribe(dna: string): string {
  return dna.replace(/T/g, "U");
}

export function backTranscribe(rna: string): string {
  return rna.replace(/U/g, "T");
}

// Standard genetic code (NCBI translation table 1).
const BASES = "TCAG";
const AA_TABLE_1 = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";

export const CODON_TABLE: Record<string, string> = (() => {
  const t: Record<string, string> = {};
  let i = 0;
  for (const a of BASES) for (const b of BASES) for (const c of BASES) t[a + b + c] = AA_TABLE_1[i++];
  return t;
})();

export const START_CODONS = new Set(["ATG"]);

/** Translate DNA or RNA from the given frame (0, 1, 2). Unknown codons become "X". */
export function translate(seq: string, frame = 0, toStop = false): string {
  const s = backTranscribe(seq);
  let out = "";
  for (let i = frame; i + 3 <= s.length; i += 3) {
    const aa = CODON_TABLE[s.slice(i, i + 3)] ?? "X";
    if (toStop && aa === "*") break;
    out += aa;
  }
  return out;
}

export interface FrameTranslation {
  label: string; // e.g. "+1", "-2"
  strand: 1 | -1;
  frame: number;
  protein: string;
}

export function sixFrameTranslation(seq: string): FrameTranslation[] {
  const s = backTranscribe(seq);
  const rc = reverseComplement(s);
  const out: FrameTranslation[] = [];
  for (let f = 0; f < 3; f++) out.push({ label: `+${f + 1}`, strand: 1, frame: f, protein: translate(s, f) });
  for (let f = 0; f < 3; f++) out.push({ label: `-${f + 1}`, strand: -1, frame: f, protein: translate(rc, f) });
  return out;
}

export interface Orf {
  strand: 1 | -1;
  frame: number;
  /** 1-based inclusive coordinates on the forward strand. */
  start: number;
  end: number;
  lengthNt: number;
  protein: string;
  complete: boolean; // ends with a stop codon
}

/** Find ATG-initiated ORFs on both strands. minAa excludes the stop codon. */
export function findOrfs(seq: string, minAa = 75): Orf[] {
  const s = backTranscribe(cleanSequence(seq));
  const n = s.length;
  const orfs: Orf[] = [];
  const scan = (strandSeq: string, strand: 1 | -1) => {
    for (let frame = 0; frame < 3; frame++) {
      let i = frame;
      while (i + 3 <= n) {
        if (START_CODONS.has(strandSeq.slice(i, i + 3))) {
          let j = i;
          let protein = "";
          let complete = false;
          while (j + 3 <= n) {
            const aa = CODON_TABLE[strandSeq.slice(j, j + 3)] ?? "X";
            j += 3;
            if (aa === "*") {
              complete = true;
              break;
            }
            protein += aa;
          }
          if (protein.length >= minAa) {
            const s0 = i; // 0-based start on this strand
            const e0 = j - 1; // 0-based inclusive end on this strand
            const [start, end] = strand === 1 ? [s0 + 1, e0 + 1] : [n - e0, n - s0];
            orfs.push({ strand, frame: frame + 1, start, end, lengthNt: e0 - s0 + 1, protein, complete });
          }
          i = j; // skip nested ATGs inside this ORF
        } else {
          i += 3;
        }
      }
    }
  };
  scan(s, 1);
  scan(reverseComplement(s), -1);
  return orfs.sort((a, b) => b.lengthNt - a.lengthNt);
}

export function composition(seq: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of seq) counts[c] = (counts[c] ?? 0) + 1;
  return counts;
}

/** GC fraction (0..1) counting S as GC and ignoring N/ambiguous bases in the denominator. */
export function gcContent(seq: string): number {
  let gc = 0;
  let at = 0;
  for (const c of seq) {
    if (c === "G" || c === "C" || c === "S") gc++;
    else if (c === "A" || c === "T" || c === "U" || c === "W") at++;
  }
  return gc + at === 0 ? 0 : gc / (gc + at);
}

/** Molecular weight (g/mol) of single-stranded DNA, OligoCalc anhydrous formula (5'-OH). */
export function ssDnaMw(seq: string): number {
  const c = composition(seq);
  const a = c.A ?? 0, t = c.T ?? 0, g = c.G ?? 0, cc = c.C ?? 0;
  if (a + t + g + cc === 0) return 0;
  return a * 313.21 + t * 304.2 + cc * 289.18 + g * 329.21 - 61.96;
}

export function dsDnaMw(seq: string): number {
  return ssDnaMw(seq) + ssDnaMw(reverseComplement(seq));
}

/** Molecular weight (g/mol) of single-stranded RNA, OligoCalc formula (5'-triphosphate). */
export function rnaMw(seq: string): number {
  const c = composition(seq);
  const a = c.A ?? 0, u = c.U ?? 0, g = c.G ?? 0, cc = c.C ?? 0;
  if (a + u + g + cc === 0) return 0;
  return a * 329.21 + u * 306.17 + cc * 305.18 + g * 345.21 + 159.0;
}

// Average residue masses (ExPASy ProtParam).
const AA_MASS: Record<string, number> = {
  A: 71.0788, R: 156.1875, N: 114.1038, D: 115.0886, C: 103.1388, E: 129.1155,
  Q: 128.1307, G: 57.0519, H: 137.1411, I: 113.1594, L: 113.1594, K: 128.1741,
  M: 131.1926, F: 147.1766, P: 97.1167, S: 87.0782, T: 101.1051, W: 186.2132,
  Y: 163.176, V: 99.1326,
};
const WATER = 18.01524;

export const AMINO_ACIDS = Object.keys(AA_MASS);

export function proteinMw(protein: string): number {
  const p = protein.replace(/\*/g, "");
  let m = 0;
  let n = 0;
  for (const c of p) {
    if (AA_MASS[c] !== undefined) {
      m += AA_MASS[c];
      n++;
    }
  }
  return n === 0 ? 0 : m + WATER;
}

// EMBOSS iep pKa values.
const PKA = { Nterm: 8.6, Cterm: 3.6, K: 10.8, R: 12.5, H: 6.5, D: 3.9, E: 4.1, C: 8.5, Y: 10.1 };

export function netCharge(protein: string, pH: number): number {
  const c = composition(protein.replace(/\*/g, ""));
  const pos = (pKa: number) => 1 / (1 + Math.pow(10, pH - pKa));
  const neg = (pKa: number) => -1 / (1 + Math.pow(10, pKa - pH));
  return (
    pos(PKA.Nterm) +
    (c.K ?? 0) * pos(PKA.K) +
    (c.R ?? 0) * pos(PKA.R) +
    (c.H ?? 0) * pos(PKA.H) +
    neg(PKA.Cterm) +
    (c.D ?? 0) * neg(PKA.D) +
    (c.E ?? 0) * neg(PKA.E) +
    (c.C ?? 0) * neg(PKA.C) +
    (c.Y ?? 0) * neg(PKA.Y)
  );
}

/** Isoelectric point by bisection on net charge (EMBOSS pKa set). */
export function isoelectricPoint(protein: string): number {
  let lo = 0;
  let hi = 14;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (netCharge(protein, mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Molar extinction coefficients at 280 nm (Pace et al. 1995), M^-1 cm^-1. */
export function extinctionCoefficient(protein: string): { reduced: number; cystines: number } {
  const c = composition(protein);
  const w = c.W ?? 0, y = c.Y ?? 0, cys = c.C ?? 0;
  const reduced = w * 5500 + y * 1490;
  return { reduced, cystines: reduced + Math.floor(cys / 2) * 125 };
}

export interface RestrictionEnzyme {
  name: string;
  site: string;
  /** Cut position after this many bases of the recognition site, top strand. */
  cut: number;
}

export const COMMON_ENZYMES: RestrictionEnzyme[] = [
  { name: "BamHI", site: "GGATCC", cut: 1 },
  { name: "BglII", site: "AGATCT", cut: 1 },
  { name: "EcoRI", site: "GAATTC", cut: 1 },
  { name: "EcoRV", site: "GATATC", cut: 3 },
  { name: "HindIII", site: "AAGCTT", cut: 1 },
  { name: "KpnI", site: "GGTACC", cut: 5 },
  { name: "NcoI", site: "CCATGG", cut: 1 },
  { name: "NdeI", site: "CATATG", cut: 2 },
  { name: "NheI", site: "GCTAGC", cut: 1 },
  { name: "NotI", site: "GCGGCCGC", cut: 2 },
  { name: "PstI", site: "CTGCAG", cut: 5 },
  { name: "SacI", site: "GAGCTC", cut: 5 },
  { name: "SalI", site: "GTCGAC", cut: 1 },
  { name: "SmaI", site: "CCCGGG", cut: 3 },
  { name: "SpeI", site: "ACTAGT", cut: 1 },
  { name: "XbaI", site: "TCTAGA", cut: 1 },
  { name: "XhoI", site: "CTCGAG", cut: 1 },
];

export interface SiteHit {
  enzyme: string;
  site: string;
  /** 1-based position of the first base of the recognition site. */
  position: number;
  /** 1-based position of the last base before the top-strand cut. */
  cutAfter: number;
}

/** Find recognition sites. All enzymes listed are palindromic, so one strand suffices. */
export function findRestrictionSites(seq: string, enzymes = COMMON_ENZYMES): SiteHit[] {
  const s = backTranscribe(seq);
  const hits: SiteHit[] = [];
  for (const e of enzymes) {
    let i = s.indexOf(e.site);
    while (i !== -1) {
      hits.push({ enzyme: e.name, site: e.site, position: i + 1, cutAfter: i + e.cut });
      i = s.indexOf(e.site, i + 1);
    }
  }
  return hits.sort((a, b) => a.position - b.position);
}

/** Find occurrences of a motif (IUPAC allowed) on both strands. Returns 1-based starts. */
export function findMotif(seq: string, motif: string): { position: number; strand: 1 | -1 }[] {
  const m = cleanSequence(motif);
  if (!m) return [];
  const iupac: Record<string, string> = {
    A: "A", C: "C", G: "G", T: "[TU]", U: "[TU]", N: "[ACGTU]", R: "[AG]", Y: "[CTU]",
    S: "[GC]", W: "[ATU]", K: "[GTU]", M: "[AC]", B: "[CGTU]", D: "[AGTU]", H: "[ACTU]", V: "[ACG]",
  };
  const toRe = (x: string) => new RegExp(`(?=(${x.split("").map((c) => iupac[c] ?? c).join("")}))`, "g");
  const out: { position: number; strand: 1 | -1 }[] = [];
  for (const match of seq.matchAll(toRe(m))) out.push({ position: (match.index ?? 0) + 1, strand: 1 });
  const rc = reverseComplement(m);
  if (rc !== m) {
    for (const match of seq.matchAll(toRe(rc))) out.push({ position: (match.index ?? 0) + 1, strand: -1 });
  }
  return out.sort((a, b) => a.position - b.position);
}

/** Wrap a sequence into lines for FASTA output. */
export function toFasta(id: string, seq: string, width = 60): string {
  const lines = [];
  for (let i = 0; i < seq.length; i += width) lines.push(seq.slice(i, i + width));
  return `>${id}\n${lines.join("\n")}\n`;
}
