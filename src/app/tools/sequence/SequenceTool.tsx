"use client";

import { useMemo, useState } from "react";
import { Callout, CopyButton, Field, FileLoader, ModeTabs, NumberInput, Stat, ToolHeader, downloadText } from "@/components/ui";
import { DEMO_FASTA } from "@/lib/bio/demo";
import {
  AMINO_ACIDS, COMMON_ENZYMES, backTranscribe, complement, composition, detectType, dsDnaMw, extinctionCoefficient,
  findMotif, findOrfs, findRestrictionSites, gcContent, isoelectricPoint, parseFasta, proteinMw, reverse,
  reverseComplement, rnaMw, sixFrameTranslation, ssDnaMw, toFasta, transcribe, type SeqType,
} from "@/lib/bio/sequence";

type Mode = "data" | "learn";
type Tab = "overview" | "transform" | "orfs" | "sites" | "motif" | "protein";

export default function SequenceTool() {
  const [mode, setMode] = useState<Mode>("data");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [typeOverride, setTypeOverride] = useState<SeqType | "auto">("auto");
  const [tab, setTab] = useState<Tab>("overview");

  const records = useMemo(() => parseFasta(text), [text]);
  const record = records[Math.min(index, records.length - 1)];
  const type: SeqType = record ? (typeOverride === "auto" ? detectType(record.seq) : typeOverride) : "dna";
  const learn = mode === "learn";

  const switchMode = (m: Mode) => {
    setMode(m);
    if (m === "learn") {
      setText(DEMO_FASTA);
      setFileName("demo (synthetic)");
      setIndex(0);
      setTypeOverride("auto");
    } else {
      setText("");
      setFileName(null);
    }
  };

  const nucleic = type !== "protein";
  const tabs: { value: Tab; label: string }[] = nucleic
    ? [
        { value: "overview", label: "Overview" },
        { value: "transform", label: "Complement & translate" },
        { value: "orfs", label: "ORF finder" },
        { value: "sites", label: "Restriction sites" },
        { value: "motif", label: "Motif search" },
      ]
    : [
        { value: "protein", label: "Protein properties" },
        { value: "motif", label: "Motif search" },
      ];
  const activeTab = tabs.some((t) => t.value === tab) ? tab : tabs[0].value;

  return (
    <>
      <ToolHeader
        title="DNA and protein sequence toolkit"
        intro="Paste or open FASTA or plain sequence. Get composition, GC content, molecular weight, reverse complement, six-frame translation, ORFs, restriction sites, motif hits and protein properties."
      >
        <div className="mt-4">
          <ModeTabs
            value={mode}
            onChange={switchMode}
            options={[
              { value: "data", label: "My data" },
              { value: "learn", label: "Demo and learn" },
            ]}
          />
        </div>
      </ToolHeader>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[360px_1fr]">
        <section className="space-y-3">
          <div className="card space-y-3">
            <FileLoader
              accept=".fa,.fasta,.fna,.faa,.ffn,.seq,.txt"
              onText={(t, n) => {
                setText(t);
                setFileName(n);
                setIndex(0);
              }}
            />
            <Field label="Sequence (FASTA or plain)">
              <textarea
                className="input seq h-56 resize-y"
                spellCheck={false}
                placeholder={">my_sequence\nATGGCC..."}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setFileName(null);
                }}
              />
            </Field>
            {fileName && <div className="text-xs text-muted">Loaded: {fileName}</div>}
            {records.length > 1 && (
              <Field label={`Record (${records.length} in file)`}>
                <select className="input" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
                  {records.map((r, i) => (
                    <option key={i} value={i}>
                      {r.id} ({r.seq.length.toLocaleString()} {detectType(r.seq) === "protein" ? "aa" : "nt"})
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Sequence type">
              <select className="input" value={typeOverride} onChange={(e) => setTypeOverride(e.target.value as SeqType | "auto")}>
                <option value="auto">Auto-detect{record ? ` (${detectType(record.seq).toUpperCase()})` : ""}</option>
                <option value="dna">DNA</option>
                <option value="rna">RNA</option>
                <option value="protein">Protein</option>
              </select>
            </Field>
          </div>
          {learn && (
            <Callout title="How to use the demo">
              The demo file holds a synthetic 820 bp gene and a short peptide. Work through each tab: find the open reading
              frame, check which enzymes cut it, and compare the strands. Every result has a short note explaining what it
              means. Switch to &ldquo;My data&rdquo; to analyse your own sequences.
            </Callout>
          )}
        </section>

        <section className="min-w-0 space-y-4">
          {!record ? (
            <div className="card text-sm text-muted">
              Paste a sequence or open a FASTA file to begin. Try <button className="text-brand-600 underline" onClick={() => switchMode("learn")}>the demo</button> to see what the tool does.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1 border-b border-line">
                {tabs.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => setTab(t.value)}
                    className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                      activeTab === t.value ? "border-brand-600 text-ink" : "border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {activeTab === "overview" && <Overview seq={record.seq} id={record.id} type={type} learn={learn} />}
              {activeTab === "transform" && <Transform seq={record.seq} id={record.id} type={type} learn={learn} />}
              {activeTab === "orfs" && <Orfs seq={record.seq} id={record.id} learn={learn} />}
              {activeTab === "sites" && <Sites seq={record.seq} learn={learn} />}
              {activeTab === "motif" && <Motif seq={record.seq} protein={!nucleic} learn={learn} />}
              {activeTab === "protein" && <ProteinView seq={record.seq} learn={learn} />}
            </>
          )}
        </section>
      </div>
    </>
  );
}

function fmt(n: number, d = 2) {
  return n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
}

function Overview({ seq, id, type, learn }: { seq: string; id: string; type: SeqType; learn: boolean }) {
  const comp = composition(seq);
  const gc = gcContent(seq);
  const bases = type === "rna" ? ["A", "C", "G", "U"] : ["A", "C", "G", "T"];
  const other = seq.length - bases.reduce((a, b) => a + (comp[b] ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Length" value={`${seq.length.toLocaleString()} ${type === "rna" ? "nt" : "bp"}`} />
        <Stat label="GC content" value={`${fmt(gc * 100, 1)} %`} />
        {type === "rna" ? (
          <Stat label="MW (ssRNA)" value={`${fmt(rnaMw(seq) / 1000)} kDa`} />
        ) : (
          <>
            <Stat label="MW (ssDNA)" value={`${fmt(ssDnaMw(seq) / 1000)} kDa`} />
            <Stat label="MW (dsDNA)" value={`${fmt(dsDnaMw(seq) / 1000)} kDa`} />
          </>
        )}
      </div>
      <div className="card">
        <h3 className="mb-3 text-sm font-semibold">Base composition</h3>
        <table className="table max-w-md">
          <thead>
            <tr>
              <th>Base</th>
              <th className="text-right">Count</th>
              <th className="text-right">%</th>
            </tr>
          </thead>
          <tbody>
            {bases.map((b) => (
              <tr key={b}>
                <td className="font-mono">{b}</td>
                <td className="text-right tabular-nums">{(comp[b] ?? 0).toLocaleString()}</td>
                <td className="text-right tabular-nums">{fmt(((comp[b] ?? 0) / seq.length) * 100, 1)}</td>
              </tr>
            ))}
            {other > 0 && (
              <tr>
                <td>Other (N, IUPAC)</td>
                <td className="text-right tabular-nums">{other.toLocaleString()}</td>
                <td className="text-right tabular-nums">{fmt((other / seq.length) * 100, 1)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <SequenceBlock title={id} seq={seq} />
      {learn && (
        <Callout title="What this means">
          GC content affects how strongly the two strands stick together: G–C pairs form three hydrogen bonds, A–T pairs
          form two. Regions above about 60 % GC melt at higher temperatures and can be harder to amplify by PCR. Molecular
          weight here uses the OligoCalc formulas (anhydrous nucleotide masses), the same ones oligo suppliers quote.
        </Callout>
      )}
    </div>
  );
}

function SequenceBlock({ title, seq }: { title: string; seq: string }) {
  const lines: string[] = [];
  for (let i = 0; i < Math.min(seq.length, 20000); i += 60) {
    const chunk = seq.slice(i, i + 60).match(/.{1,10}/g)!.join(" ");
    lines.push(`${String(i + 1).padStart(7)}  ${chunk}`);
  }
  return (
    <div className="card">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <div className="flex gap-2">
          <CopyButton text={seq} />
          <button className="btn-secondary px-2 py-1 text-xs" onClick={() => downloadText(`${title}.fasta`, toFasta(title, seq))}>
            FASTA
          </button>
        </div>
      </div>
      <pre className="seq max-h-80 overflow-auto rounded-md bg-paper p-3 whitespace-pre">{lines.join("\n")}</pre>
      {seq.length > 20000 && <div className="mt-1 text-xs text-muted">Showing the first 20,000 bases. Copy or download for the full sequence.</div>}
    </div>
  );
}

function Transform({ seq, id, type, learn }: { seq: string; id: string; type: SeqType; learn: boolean }) {
  const rna = type === "rna";
  const outputs = [
    { key: "rc", label: "Reverse complement", value: reverseComplement(seq, rna) },
    { key: "c", label: "Complement", value: complement(seq, rna) },
    { key: "r", label: "Reverse", value: reverse(seq) },
    rna
      ? { key: "bt", label: "Back-transcribed (DNA)", value: backTranscribe(seq) }
      : { key: "t", label: "Transcribed (RNA)", value: transcribe(seq) },
  ];
  const frames = sixFrameTranslation(seq);
  return (
    <div className="space-y-4">
      {outputs.map((o) => (
        <div key={o.key} className="card">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{o.label}</h3>
            <div className="flex gap-2">
              <CopyButton text={o.value} />
              <button className="btn-secondary px-2 py-1 text-xs" onClick={() => downloadText(`${id}_${o.key}.fasta`, toFasta(`${id}_${o.key}`, o.value))}>
                FASTA
              </button>
            </div>
          </div>
          <div className="seq max-h-32 overflow-auto rounded-md bg-paper p-2">{o.value}</div>
        </div>
      ))}
      <div className="card">
        <h3 className="mb-2 text-sm font-semibold">Six-frame translation (standard genetic code)</h3>
        <div className="space-y-2">
          {frames.map((f) => (
            <div key={f.label} className="flex gap-3">
              <span className="w-8 shrink-0 font-mono text-xs text-muted">{f.label}</span>
              <div className="seq max-h-24 min-w-0 flex-1 overflow-auto">{highlightProtein(f.protein)}</div>
              <CopyButton text={f.protein} />
            </div>
          ))}
        </div>
      </div>
      {learn && (
        <Callout title="What this means">
          DNA is double-stranded and the two strands run in opposite directions, so the partner strand is the{" "}
          <em>reverse</em> complement. A gene can sit on either strand and start in any of three positions, giving six
          possible reading frames. In the translations, <span className="font-mono text-emerald-700">M</span> marks a
          methionine (a possible start) and <span className="font-mono text-rose-600">*</span> a stop codon. A long stretch
          with no stops is a candidate gene.
        </Callout>
      )}
    </div>
  );
}

function highlightProtein(p: string) {
  return p.split("").map((c, i) =>
    c === "*" ? (
      <span key={i} className="text-rose-600">*</span>
    ) : c === "M" ? (
      <span key={i} className="font-semibold text-emerald-700">M</span>
    ) : (
      c
    ),
  );
}

function Orfs({ seq, id, learn }: { seq: string; id: string; learn: boolean }) {
  const [minAa, setMinAa] = useState(learn ? 50 : 100);
  const orfs = useMemo(() => findOrfs(seq, Number.isFinite(minAa) ? minAa : 0), [seq, minAa]);
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-4">
        <div className="w-40">
          <Field label="Minimum length (aa)">
            <NumberInput value={minAa} onChange={setMinAa} min={0} />
          </Field>
        </div>
        <div className="text-sm text-muted">
          {orfs.length} ORF{orfs.length === 1 ? "" : "s"} starting with ATG, on both strands, longest first.
        </div>
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Strand</th>
              <th>Frame</th>
              <th className="text-right">Start</th>
              <th className="text-right">End</th>
              <th className="text-right">Length (nt)</th>
              <th className="text-right">Protein (aa)</th>
              <th>Stop</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orfs.slice(0, 200).map((o, i) => (
              <tr key={i} className={open === i ? "bg-brand-50" : ""}>
                <td>{i + 1}</td>
                <td>{o.strand === 1 ? "+" : "−"}</td>
                <td>{o.frame}</td>
                <td className="text-right tabular-nums">{o.start.toLocaleString()}</td>
                <td className="text-right tabular-nums">{o.end.toLocaleString()}</td>
                <td className="text-right tabular-nums">{o.lengthNt.toLocaleString()}</td>
                <td className="text-right tabular-nums">{o.protein.length.toLocaleString()}</td>
                <td>{o.complete ? "yes" : "runs off end"}</td>
                <td>
                  <button className="text-xs text-brand-600 underline" onClick={() => setOpen(open === i ? null : i)}>
                    {open === i ? "Hide" : "Show"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open !== null && orfs[open] && (
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">ORF {open + 1} protein</h3>
            <div className="flex gap-2">
              <CopyButton text={orfs[open].protein} />
              <button
                className="btn-secondary px-2 py-1 text-xs"
                onClick={() => downloadText(`${id}_orf${open + 1}.faa`, toFasta(`${id}_orf${open + 1}`, orfs[open].protein))}
              >
                FASTA
              </button>
            </div>
          </div>
          <div className="seq rounded-md bg-paper p-2">{orfs[open].protein}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="MW" value={`${fmt(proteinMw(orfs[open].protein) / 1000)} kDa`} />
            <Stat label="pI" value={fmt(isoelectricPoint(orfs[open].protein))} />
          </div>
        </div>
      )}
      {learn && (
        <Callout title="What this means">
          An open reading frame (ORF) runs from a start codon (ATG) to the first in-frame stop (TAA, TAG or TGA). Random
          DNA hits a stop about every 21 codons, so an ORF of 100+ codons is unlikely by chance and often marks a real gene.
          The demo gene has one designed ORF of 161 codons; the short ones are chance hits. Coordinates are 1-based on the
          top strand, as in GenBank.
        </Callout>
      )}
    </div>
  );
}

function Sites({ seq, learn }: { seq: string; learn: boolean }) {
  const hits = useMemo(() => findRestrictionSites(seq), [seq]);
  const counts = new Map<string, number>();
  for (const h of hits) counts.set(h.enzyme, (counts.get(h.enzyme) ?? 0) + 1);
  const nonCutters = COMMON_ENZYMES.filter((e) => !counts.has(e.name));
  return (
    <div className="space-y-4">
      <div className="card">
        <h3 className="mb-1 text-sm font-semibold">Site map</h3>
        <SiteMap length={seq.length} hits={hits} />
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Enzyme</th>
              <th>Site</th>
              <th className="text-right">Cuts</th>
              <th>Positions (cut after)</th>
            </tr>
          </thead>
          <tbody>
            {[...counts.entries()].map(([name, n]) => {
              const e = COMMON_ENZYMES.find((x) => x.name === name)!;
              return (
                <tr key={name}>
                  <td className="font-medium">{name}</td>
                  <td className="font-mono text-xs">
                    {e.site.slice(0, e.cut)}^{e.site.slice(e.cut)}
                  </td>
                  <td className="text-right tabular-nums">{n}</td>
                  <td className="tabular-nums">
                    {hits
                      .filter((h) => h.enzyme === name)
                      .map((h) => h.cutAfter.toLocaleString())
                      .join(", ")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">
          Do not cut: {nonCutters.map((e) => e.name).join(", ") || "none"}.
        </p>
      </div>
      {learn && (
        <Callout title="What this means">
          Restriction enzymes cut DNA at short palindromic sites (the sequence reads the same on both strands, 5′→3′). To
          clone a gene you usually want enzymes that cut <em>once</em> at each end and not inside the gene. In the demo,
          EcoRI cuts twice, so it would chop the fragment; BamHI and HindIII each cut once.
        </Callout>
      )}
    </div>
  );
}

function SiteMap({ length, hits }: { length: number; hits: { enzyme: string; cutAfter: number }[] }) {
  const W = 800;
  const x = (p: number) => 20 + (p / Math.max(1, length)) * (W - 40);
  return (
    <svg viewBox={`0 0 ${W} 90`} className="w-full" role="img" aria-label="Restriction site map">
      <line x1={20} x2={W - 20} y1={60} y2={60} stroke="var(--color-ink)" strokeWidth={2} />
      <text x={20} y={80} fontSize={11} fill="var(--color-muted)">1</text>
      <text x={W - 20} y={80} fontSize={11} fill="var(--color-muted)" textAnchor="end">{length.toLocaleString()}</text>
      {hits.map((h, i) => (
        <g key={i}>
          <title>{`${h.enzyme} cuts after ${h.cutAfter}`}</title>
          <line x1={x(h.cutAfter)} x2={x(h.cutAfter)} y1={50} y2={70} stroke="var(--color-brand-600)" strokeWidth={2} />
          <text x={x(h.cutAfter)} y={40 - (i % 3) * 13} fontSize={11} textAnchor="middle" fill="var(--color-ink)">
            {h.enzyme}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Motif({ seq, protein, learn }: { seq: string; protein: boolean; learn: boolean }) {
  const [motif, setMotif] = useState(learn ? "GCCACCATG" : "");
  const hits = useMemo(() => {
    if (!motif) return [];
    if (protein) {
      const m = motif.toUpperCase();
      const out: { position: number; strand: 1 | -1 }[] = [];
      let i = seq.indexOf(m);
      while (i !== -1) {
        out.push({ position: i + 1, strand: 1 });
        i = seq.indexOf(m, i + 1);
      }
      return out;
    }
    return findMotif(seq, motif);
  }, [seq, motif, protein]);
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <Field label="Motif" hint={protein ? "Exact amino-acid match." : "IUPAC codes allowed (N, R, Y, S, W…). Both strands are searched."}>
          <input className="input font-mono" value={motif} onChange={(e) => setMotif(e.target.value.toUpperCase())} />
        </Field>
        <div className="text-sm text-muted">{motif ? `${hits.length} match${hits.length === 1 ? "" : "es"}` : "Enter a motif."}</div>
        {hits.length > 0 && (
          <table className="table max-w-sm">
            <thead>
              <tr>
                <th className="text-right">Position</th>
                <th>Strand</th>
              </tr>
            </thead>
            <tbody>
              {hits.slice(0, 500).map((h, i) => (
                <tr key={i}>
                  <td className="text-right tabular-nums">{h.position.toLocaleString()}</td>
                  <td>{h.strand === 1 ? "+" : "−"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {learn && !protein && (
        <Callout title="What this means">
          GCCACCATG is the core of the Kozak consensus (GCCACCATGG) that helps ribosomes recognise the start codon in
          vertebrate mRNA. The demo gene was built with one at the start of its ORF. Try degenerate motifs too: <span className="font-mono">GGATCC</span>{" "}
          (BamHI) or <span className="font-mono">TATAWAW</span> (TATA box).
        </Callout>
      )}
    </div>
  );
}

function ProteinView({ seq, learn }: { seq: string; learn: boolean }) {
  const p = seq.replace(/\*/g, "");
  const comp = composition(p);
  const ext = extinctionCoefficient(p);
  const mw = proteinMw(p);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Length" value={`${p.length.toLocaleString()} aa`} />
        <Stat label="Molecular weight" value={`${fmt(mw / 1000)} kDa`} sub="average mass" />
        <Stat label="Isoelectric point" value={fmt(isoelectricPoint(p))} sub="EMBOSS pKa set" />
        <Stat
          label="Ext. coeff. 280 nm"
          value={ext.reduced.toLocaleString()}
          sub={ext.reduced ? `A280 of 1 mg/mL: ${fmt(ext.reduced / mw, 3)}` : "no W or Y"}
        />
      </div>
      <div className="card overflow-x-auto">
        <h3 className="mb-2 text-sm font-semibold">Amino-acid composition</h3>
        <div className="grid grid-cols-4 gap-x-6 gap-y-1 text-sm sm:grid-cols-5">
          {AMINO_ACIDS.map((a) => (
            <div key={a} className="flex justify-between tabular-nums">
              <span className="font-mono">{a}</span>
              <span>
                {comp[a] ?? 0} <span className="text-muted">({fmt(((comp[a] ?? 0) / p.length) * 100, 1)}%)</span>
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          Extinction coefficient assuming all Cys reduced: {ext.reduced.toLocaleString()} M⁻¹cm⁻¹; assuming all form
          cystines: {ext.cystines.toLocaleString()} M⁻¹cm⁻¹ (Pace et al. 1995).
        </p>
      </div>
      <SequenceBlock title="protein" seq={p} />
      {learn && (
        <Callout title="What this means">
          The isoelectric point (pI) is the pH at which the protein carries no net charge; proteins are least soluble there,
          which matters for purification and gel electrophoresis. The extinction coefficient lets you work out protein
          concentration from absorbance at 280 nm, which comes mostly from tryptophan (W) and tyrosine (Y).
        </Callout>
      )}
    </div>
  );
}
