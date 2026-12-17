"use client";

import { useMemo, useState } from "react";
import { Callout, CopyButton, Field, FileLoader, ModeTabs, NumberInput, Stat, ToolHeader, downloadText } from "@/components/ui";
import { toCsv } from "@/lib/bio/csv";
import { DEMO_TEMPLATE } from "@/lib/bio/demo";
import {
  DEFAULT_CONDITIONS, DEFAULT_DESIGN, analyzePrimer, designPrimers, dimer, inSilicoPcr,
  type Conditions, type DesignResult, type DesignSettings, type PrimerReport,
} from "@/lib/bio/primer";
import { cleanSequence, parseFasta } from "@/lib/bio/sequence";

type Mode = "design" | "check" | "learn";


export default function PrimerTool() {
  const [mode, setMode] = useState<Mode>("design");
  const [template, setTemplate] = useState("");
  const [settings, setSettings] = useState<DesignSettings>(DEFAULT_DESIGN);
  const [result, setResult] = useState<DesignResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [fwd, setFwd] = useState("");
  const [rev, setRev] = useState("");

  const templateSeq = useMemo(() => {
    const recs = parseFasta(template);
    return recs[0]?.seq.replace(/U/g, "T") ?? "";
  }, [template]);

  const learn = mode === "learn";

  const switchMode = (m: Mode) => {
    setMode(m);
    setResult(null);
    if (m === "learn") {
      setTemplate(`>${DEMO_TEMPLATE.id}\n${DEMO_TEMPLATE.seq}`);
      setSettings({ ...DEFAULT_DESIGN, productMin: 150, productMax: 300 });
    }
  };

  const run = () => {
    setBusy(true);
    setTimeout(() => {
      setResult(designPrimers(templateSeq, settings));
      setBusy(false);
    }, 20);
  };

  const set = <K extends keyof DesignSettings>(k: K, v: DesignSettings[K]) => setSettings((s) => ({ ...s, [k]: v }));
  const setCond = <K extends keyof Conditions>(k: K, v: number) => setSettings((s) => ({ ...s, conditions: { ...s.conditions, [k]: v } }));

  return (
    <>
      <ToolHeader
        title="PCR primer designer"
        intro="Design primer pairs for a template, or check primers you already have. Tm uses SantaLucia nearest-neighbour thermodynamics with salt and Mg²⁺ correction, matching Primer3 to within 0.5 °C."
      >
        <div className="mt-4">
          <ModeTabs
            value={mode}
            onChange={switchMode}
            options={[
              { value: "design", label: "Design primers" },
              { value: "check", label: "Check my primers" },
              { value: "learn", label: "Demo and learn" },
            ]}
          />
        </div>
      </ToolHeader>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {learn && (
          <Callout title="How to use the demo">
            The synthetic demo gene is loaded below. Press <strong>Design primers</strong>, then open a pair to see its
            product, Tm and dimer checks. Try narrowing the Tm range, or set a target region (for example 300 to 320) and
            watch the primers move to flank it.
          </Callout>
        )}

        {mode !== "check" ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="card space-y-3">
              <FileLoader
                accept=".fa,.fasta,.fna,.seq,.txt"
                onText={(t) => {
                  setTemplate(t);
                  setResult(null);
                }}
              />
              <Field label={`Template (FASTA or plain)${templateSeq ? ` · ${templateSeq.length.toLocaleString()} bp` : ""}`}>
                <textarea
                  className="input seq h-48 resize-y"
                  spellCheck={false}
                  value={template}
                  placeholder="Paste the DNA sequence to amplify from"
                  onChange={(e) => {
                    setTemplate(e.target.value);
                    setResult(null);
                  }}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Target start (opt.)">
                  <NumberInput value={settings.targetStart ?? NaN} onChange={(v) => set("targetStart", Number.isFinite(v) ? v : undefined)} />
                </Field>
                <Field label="Target end (opt.)">
                  <NumberInput value={settings.targetEnd ?? NaN} onChange={(v) => set("targetEnd", Number.isFinite(v) ? v : undefined)} />
                </Field>
                <Field label="Product min (bp)">
                  <NumberInput value={settings.productMin} onChange={(v) => set("productMin", v)} />
                </Field>
                <Field label="Product max (bp)">
                  <NumberInput value={settings.productMax} onChange={(v) => set("productMax", v)} />
                </Field>
              </div>
              <div className="flex items-center gap-3">
                <button className="btn-primary" disabled={!templateSeq || busy} onClick={run}>
                  {busy ? "Designing…" : "Design primers"}
                </button>
                {templateSeq.length > 20000 && <span className="text-xs text-muted">Long template: this can take a few seconds.</span>}
              </div>
            </div>
            <SettingsPanel settings={settings} set={set} setCond={setCond} />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="card space-y-3">
              <Field label="Forward primer (5′→3′)">
                <input className="input font-mono" value={fwd} onChange={(e) => setFwd(e.target.value)} placeholder="e.g. AGCGGATAACAATTTCACACAGGA" />
              </Field>
              <Field label="Reverse primer (5′→3′)">
                <input className="input font-mono" value={rev} onChange={(e) => setRev(e.target.value)} placeholder="optional" />
              </Field>
              <Field label="Template for in-silico PCR (optional)">
                <textarea className="input seq h-28" spellCheck={false} value={template} onChange={(e) => setTemplate(e.target.value)} />
              </Field>
            </div>
            <SettingsPanel settings={settings} set={set} setCond={setCond} conditionsOnly />
          </div>
        )}

        {mode === "check" && <CheckResults fwd={fwd} rev={rev} template={templateSeq} conditions={settings.conditions} />}
        {mode !== "check" && result && <DesignResults result={result} template={templateSeq} conditions={settings.conditions} learn={learn} />}
      </div>
    </>
  );
}

function SettingsPanel({
  settings,
  set,
  setCond,
  conditionsOnly,
}: {
  settings: DesignSettings;
  set: <K extends keyof DesignSettings>(k: K, v: DesignSettings[K]) => void;
  setCond: <K extends keyof Conditions>(k: K, v: number) => void;
  conditionsOnly?: boolean;
}) {
  return (
    <div className="card space-y-4">
      {!conditionsOnly && (
        <>
          <div>
            <div className="label">Primer length (min / opt / max)</div>
            <div className="grid grid-cols-3 gap-2">
              <NumberInput value={settings.lengthMin} onChange={(v) => set("lengthMin", v)} />
              <NumberInput value={settings.lengthOpt} onChange={(v) => set("lengthOpt", v)} />
              <NumberInput value={settings.lengthMax} onChange={(v) => set("lengthMax", v)} />
            </div>
          </div>
          <div>
            <div className="label">Tm °C (min / opt / max)</div>
            <div className="grid grid-cols-3 gap-2">
              <NumberInput value={settings.tmMin} step={0.5} onChange={(v) => set("tmMin", v)} />
              <NumberInput value={settings.tmOpt} step={0.5} onChange={(v) => set("tmOpt", v)} />
              <NumberInput value={settings.tmMax} step={0.5} onChange={(v) => set("tmMax", v)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="GC min %">
              <NumberInput value={settings.gcMin} onChange={(v) => set("gcMin", v)} />
            </Field>
            <Field label="GC max %">
              <NumberInput value={settings.gcMax} onChange={(v) => set("gcMax", v)} />
            </Field>
            <Field label="Max ΔTm">
              <NumberInput value={settings.maxTmDiff} step={0.5} onChange={(v) => set("maxTmDiff", v)} />
            </Field>
          </div>
        </>
      )}
      <div>
        <div className="label">Reaction conditions</div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Na⁺/K⁺ mM">
            <NumberInput value={settings.conditions.naMm} onChange={(v) => setCond("naMm", v)} />
          </Field>
          <Field label="Mg²⁺ mM">
            <NumberInput value={settings.conditions.mgMm} step={0.1} onChange={(v) => setCond("mgMm", v)} />
          </Field>
          <Field label="dNTP mM">
            <NumberInput value={settings.conditions.dntpMm} step={0.1} onChange={(v) => setCond("dntpMm", v)} />
          </Field>
          <Field label="Primer nM">
            <NumberInput value={settings.conditions.oligoNm} step={10} onChange={(v) => setCond("oligoNm", v)} />
          </Field>
        </div>
        <button className="mt-2 text-xs text-brand-600 underline" onClick={() => set("conditions", DEFAULT_CONDITIONS)}>
          Reset conditions
        </button>
      </div>
    </div>
  );
}

const f1 = (n: number) => n.toFixed(1);

function DesignResults({ result, template, conditions, learn }: { result: DesignResult; template: string; conditions: Conditions; learn: boolean }) {
  const [open, setOpen] = useState(0);
  const pair = result.pairs[open];
  const csv = () =>
    toCsv([
      ["Pair", "Forward", "Fwd 5′ pos", "Fwd Tm", "Fwd GC%", "Reverse", "Rev 5′ pos", "Rev Tm", "Rev GC%", "Product bp", "Penalty"],
      ...result.pairs.map((p, i) => [
        i + 1, p.forward.seq, p.forward.start, f1(p.forward.tm), f1(p.forward.gc), p.reverse.seq, p.reverse.end,
        f1(p.reverse.tm), f1(p.reverse.gc), p.productSize, p.penalty.toFixed(2),
      ]),
    ]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted">
          {result.forwardConsidered.toLocaleString()} forward and {result.reverseConsidered.toLocaleString()} reverse
          candidates passed the filters. Best {result.pairs.length} pair{result.pairs.length === 1 ? "" : "s"}, each
          checked to give a single product on the template:
        </div>
        {result.pairs.length > 0 && (
          <button className="btn-secondary text-xs" onClick={() => downloadText("primer_pairs.csv", csv(), "text/csv")}>
            Download CSV
          </button>
        )}
      </div>
      {result.notes.map((n) => (
        <div key={n} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{n}</div>
      ))}
      {result.pairs.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Forward 5′→3′</th>
                <th className="text-right">Tm</th>
                <th>Reverse 5′→3′</th>
                <th className="text-right">Tm</th>
                <th className="text-right">Product</th>
                <th className="text-right">Penalty</th>
              </tr>
            </thead>
            <tbody>
              {result.pairs.map((p, i) => (
                <tr key={i} onClick={() => setOpen(i)} className={`cursor-pointer ${open === i ? "bg-brand-50" : "hover:bg-paper"}`}>
                  <td>{i + 1}</td>
                  <td className="font-mono text-xs">{p.forward.seq}</td>
                  <td className="text-right tabular-nums">{f1(p.forward.tm)}</td>
                  <td className="font-mono text-xs">{p.reverse.seq}</td>
                  <td className="text-right tabular-nums">{f1(p.reverse.tm)}</td>
                  <td className="text-right tabular-nums">{p.productSize} bp</td>
                  <td className="text-right tabular-nums">{p.penalty.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pair && (
        <div className="card space-y-4">
          <h3 className="text-sm font-semibold">Pair {open + 1}</h3>
          <AmpliconMap length={template.length} fStart={pair.forward.start} fEnd={pair.forward.end} rStart={pair.reverse.start} rEnd={pair.reverse.end} />
          <div className="grid gap-4 md:grid-cols-2">
            <PrimerCard title="Forward" report={analyzePrimer(pair.forward.seq, conditions)} position={`${pair.forward.start}–${pair.forward.end}`} />
            <PrimerCard title="Reverse" report={analyzePrimer(pair.reverse.seq, conditions)} position={`${pair.reverse.start}–${pair.reverse.end} (− strand)`} />
          </div>
          <div>
            <div className="label">Primer-dimer (forward × reverse)</div>
            <pre className="seq overflow-x-auto rounded-md bg-paper p-2 whitespace-pre">{pair.crossDimer.picture}</pre>
            <div className="text-xs text-muted">
              Longest complementary run {pair.crossDimer.maxRun} bp; at a 3′ end {pair.crossDimer.threePrimeRun} bp.
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <div className="label">Product ({pair.productSize} bp)</div>
              <CopyButton text={pair.product} />
            </div>
            <div className="seq max-h-32 overflow-auto rounded-md bg-paper p-2">{pair.product}</div>
          </div>
        </div>
      )}
      {learn && (
        <Callout title="What makes a good primer pair">
          Primers of 18–25 bases with 40–60 % GC and a Tm near 60 °C bind specifically. Both primers should have similar Tm
          (within 2 °C) so one annealing temperature suits both. One or two G/C bases at the 3′ end (a &ldquo;GC clamp&rdquo;)
          help the polymerase start, but more can cause mispriming. Primers must not pair with themselves or each other,
          especially at their 3′ ends, or they form primer-dimers instead of your product. The penalty score adds up how far
          each pair is from ideal; lower is better.
        </Callout>
      )}
    </div>
  );
}

function AmpliconMap({ length, fStart, fEnd, rStart, rEnd }: { length: number; fStart: number; fEnd: number; rStart: number; rEnd: number }) {
  const W = 800;
  const x = (p: number) => 20 + (p / Math.max(1, length)) * (W - 40);
  return (
    <svg viewBox={`0 0 ${W} 64`} className="w-full" role="img" aria-label="Primer positions on the template">
      <line x1={20} x2={W - 20} y1={36} y2={36} stroke="var(--color-line)" strokeWidth={6} strokeLinecap="round" />
      <rect x={x(fStart)} y={33} width={Math.max(2, x(rEnd) - x(fStart))} height={6} rx={3} fill="var(--color-brand-200)" />
      <path d={`M${x(fStart)},22 L${x(fEnd)},22 l-5,-4 M${x(fEnd)},22 l-5,4`} stroke="var(--color-series-1)" strokeWidth={2} fill="none" />
      <path d={`M${x(rEnd)},50 L${x(rStart)},50 l5,-4 M${x(rStart)},50 l5,4`} stroke="var(--color-series-2)" strokeWidth={2} fill="none" />
      <text x={x(fStart)} y={14} fontSize={11} fill="var(--color-ink)">F {fStart}</text>
      <text x={x(rEnd)} y={62} fontSize={11} fill="var(--color-ink)" textAnchor="end">R {rEnd}</text>
      <text x={20} y={62} fontSize={10} fill="var(--color-muted)">1</text>
      <text x={W - 20} y={14} fontSize={10} fill="var(--color-muted)" textAnchor="end">{length.toLocaleString()} bp</text>
    </svg>
  );
}

function PrimerCard({ title, report, position }: { title: string; report: PrimerReport; position?: string }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">
          {title} {position && <span className="font-normal text-muted">· {position}</span>}
        </div>
        <CopyButton text={report.seq} />
      </div>
      <div className="mt-1 font-mono text-sm break-all">5′-{report.seq}-3′</div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Tm (NN)" value={`${f1(report.tm)} °C`} sub={`basic ${f1(report.basicTm)} °C`} />
        <Stat label="GC" value={`${f1(report.gc * 100)} %`} sub={`${report.length} nt`} />
        <Stat label="3′ ΔG" value={report.threePrimeDg.toFixed(1)} sub="kcal/mol, last 5" />
      </div>
      <div className="mt-2 text-xs text-muted">
        Self-dimer run {report.selfDimer.maxRun} bp (3′: {report.selfDimer.threePrimeRun}) · hairpin stem {report.hairpin.stem} bp · GC clamp {report.gcClamp}/5
      </div>
      {report.warnings.length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-xs text-amber-800">
          {report.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : (
        <div className="mt-2 text-xs text-emerald-700">✓ No issues found by the standard checks.</div>
      )}
    </div>
  );
}

function CheckResults({ fwd, rev, template, conditions }: { fwd: string; rev: string; template: string; conditions: Conditions }) {
  const f = cleanSequence(fwd);
  const r = cleanSequence(rev);
  if (!f && !r) return <div className="card text-sm text-muted">Enter at least one primer.</div>;
  const fr = f ? analyzePrimer(f, conditions) : null;
  const rr = r ? analyzePrimer(r, conditions) : null;
  const cross = f && r ? dimer(f, r) : null;
  const products = f && r && template ? inSilicoPcr(f, r, template) : null;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {fr && <PrimerCard title="Forward" report={fr} />}
        {rr && <PrimerCard title="Reverse" report={rr} />}
      </div>
      {fr && rr && (
        <div className="card space-y-2">
          <div className="text-sm">
            Tm difference: <strong>{Math.abs(fr.tm - rr.tm).toFixed(1)} °C</strong>
            {Math.abs(fr.tm - rr.tm) > 2 && <span className="text-amber-800"> (more than 2 °C apart)</span>}
          </div>
          {cross && (
            <>
              <div className="label">Cross-dimer</div>
              <pre className="seq overflow-x-auto rounded-md bg-paper p-2 whitespace-pre">{cross.picture}</pre>
              <div className="text-xs text-muted">
                Longest run {cross.maxRun} bp; at a 3′ end {cross.threePrimeRun} bp.
                {cross.threePrimeRun >= 4 && <span className="text-amber-800"> Risk of primer-dimer.</span>}
              </div>
            </>
          )}
        </div>
      )}
      {products && (
        <div className="card">
          <h3 className="mb-2 text-sm font-semibold">In-silico PCR</h3>
          {products.length === 0 ? (
            <p className="text-sm text-muted">No product: the primers do not both bind this template in the right orientation (up to 2 mismatches, exact last 3 bases at the 3′ end).</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th className="text-right">Size</th>
                  <th>Forward site</th>
                  <th>Reverse site</th>
                  <th>Mismatches</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {products.slice(0, 20).map((p, i) => (
                  <tr key={i}>
                    <td className="text-right tabular-nums">{p.size} bp</td>
                    <td>{p.forwardSite.start}–{p.forwardSite.end}</td>
                    <td>{p.reverseSite.start}–{p.reverseSite.end}</td>
                    <td>{p.forwardSite.mismatches} / {p.reverseSite.mismatches}</td>
                    <td><CopyButton text={p.sequence} label="Copy product" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {products.length > 1 && <p className="mt-2 text-xs text-amber-800">More than one product: expect extra bands.</p>}
        </div>
      )}
    </div>
  );
}
