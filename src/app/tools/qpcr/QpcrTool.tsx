"use client";

import { useMemo, useState } from "react";
import { Callout, Field, FileLoader, ModeTabs, NumberInput, ToolHeader, downloadText } from "@/components/ui";
import { toCsv } from "@/lib/bio/csv";
import {
  DEFAULT_SIMULATION, analyze, guessCalibrator, guessReferenceGenes, listGenes, listGroups, parseQpcrTable,
  simulate, standardCurve, wellsToCsv, type AnalysisSettings, type SimulationSettings, type Well,
} from "@/lib/bio/qpcr";
import { FoldChart } from "./FoldChart";

type Mode = "data" | "learn" | "efficiency";

const TEMPLATE_CSV = `Sample,Group,Gene,Ct
Ctrl_1,Control,GAPDH,18.02
Ctrl_1,Control,GAPDH,18.10
Ctrl_1,Control,MYGENE,25.31
Ctrl_1,Control,MYGENE,25.20
Treated_1,Treated,GAPDH,18.05
Treated_1,Treated,GAPDH,17.98
Treated_1,Treated,MYGENE,23.12
Treated_1,Treated,MYGENE,23.30
`;

const fmtP = (p: number | null) => (p === null || !Number.isFinite(p) ? "—" : p < 0.001 ? "<0.001" : p.toFixed(3));
const f2 = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : "—");

export default function QpcrTool() {
  const [mode, setMode] = useState<Mode>("data");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [sim, setSim] = useState<SimulationSettings>(DEFAULT_SIMULATION);
  const [groupOverride, setGroupOverride] = useState<Record<string, string>>({});

  const parsed = useMemo(() => (mode === "data" && text ? parseQpcrTable(text) : null), [mode, text]);
  const simWells = useMemo(() => (mode === "learn" ? simulate(sim) : null), [mode, sim]);

  const baseWells: Well[] = useMemo(() => (mode === "learn" ? simWells ?? [] : parsed?.wells ?? []), [mode, simWells, parsed]);
  const wells = useMemo(
    () => baseWells.map((w) => (groupOverride[w.sample] ? { ...w, group: groupOverride[w.sample] } : w)),
    [baseWells, groupOverride],
  );
  const genes = useMemo(() => listGenes(wells), [wells]);
  const groups = useMemo(() => listGroups(wells), [wells]);

  // User choices; reference genes and calibrator fall back to a guess when unset or no longer present
  const [userSettings, setSettings] = useState<AnalysisSettings>({
    referenceGenes: [],
    calibratorGroup: "",
    method: "livak",
    efficiencies: {},
    ctCutoff: 35,
    excludeHighCt: true,
    replicateSdLimit: 0.5,
  });
  const [refsTouched, setRefsTouched] = useState(false);
  const settings: AnalysisSettings = useMemo(() => {
    const present = userSettings.referenceGenes.filter((g) => genes.includes(g));
    return {
      ...userSettings,
      referenceGenes: refsTouched && present.length ? present : refsTouched && userSettings.referenceGenes.length === 0 ? [] : guessReferenceGenes(genes),
      calibratorGroup: groups.includes(userSettings.calibratorGroup) ? userSettings.calibratorGroup : guessCalibrator(groups),
    };
  }, [userSettings, refsTouched, genes, groups]);

  const result = useMemo(() => (wells.length && settings.referenceGenes.length ? analyze(wells, settings) : null), [wells, settings]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setGroupOverride({});
    setRefsTouched(false);
  };

  const samples = useMemo(() => [...new Set(baseWells.map((w) => w.sample))], [baseWells]);
  const needsGroups = mode === "data" && parsed && !parsed.hadGroupColumn;

  return (
    <>
      <ToolHeader
        title="qPCR gene expression calculator"
        intro="Relative expression from Ct (Cq) values by the Livak 2^−ΔΔCt method or the efficiency-corrected Pfaffl method. Handles technical replicates, several reference genes, quality flags and a Welch t-test against the control group."
      >
        <div className="mt-4">
          <ModeTabs
            value={mode}
            onChange={switchMode}
            options={[
              { value: "data", label: "My data" },
              { value: "learn", label: "Simulate and learn" },
              { value: "efficiency", label: "Primer efficiency" },
            ]}
          />
        </div>
      </ToolHeader>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {mode === "efficiency" ? (
          <EfficiencyTool />
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
              {mode === "data" ? (
                <div className="card space-y-3">
                  <FileLoader
                    accept=".csv,.tsv,.txt"
                    onText={(t, n) => {
                      setText(t);
                      setFileName(n);
                      setGroupOverride({});
                    }}
                  />
                  <Field
                    label="Ct table"
                    hint="One row per well with Sample, Gene (or Target) and Ct (or Cq) columns; Group is optional. CSV or tab-separated, and exports from QuantStudio, CFX and LightCycler work once saved as CSV."
                  >
                    <textarea
                      className="input seq h-48"
                      spellCheck={false}
                      value={text}
                      onChange={(e) => {
                        setText(e.target.value);
                        setFileName(null);
                      }}
                      placeholder={TEMPLATE_CSV}
                    />
                  </Field>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    {fileName && <span>Loaded: {fileName}</span>}
                    <button className="text-brand-600 underline" onClick={() => downloadText("qpcr_template.csv", TEMPLATE_CSV, "text/csv")}>
                      Download a template
                    </button>
                    {parsed && <span>{parsed.wells.length} wells · {samples.length} samples · {genes.length} genes</span>}
                  </div>
                  {parsed?.warnings.map((w) => (
                    <div key={w} className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">{w}</div>
                  ))}
                </div>
              ) : (
                <SimulationPanel sim={sim} setSim={setSim} onExport={() => simWells && downloadText("simulated_qpcr.csv", wellsToCsv(simWells), "text/csv")} />
              )}

              <div className="card space-y-4">
                <Field label="Method">
                  <select className="input" value={settings.method} onChange={(e) => setSettings({ ...settings, method: e.target.value as "livak" | "pfaffl" })}>
                    <option value="livak">Livak 2^−ΔΔCt (assumes 100 % efficiency)</option>
                    <option value="pfaffl">Pfaffl (efficiency-corrected)</option>
                  </select>
                </Field>
                <div>
                  <div className="label">Reference gene(s)</div>
                  {genes.length === 0 && <div className="text-xs text-muted">Load data first.</div>}
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {genes.map((g) => (
                      <label key={g} className="flex items-center gap-1.5 text-sm">
                        <input
                          type="checkbox"
                          checked={settings.referenceGenes.includes(g)}
                          onChange={(e) => {
                            setRefsTouched(true);
                            setSettings({
                              ...settings,
                              referenceGenes: e.target.checked ? [...settings.referenceGenes, g] : settings.referenceGenes.filter((x) => x !== g),
                            });
                          }}
                        />
                        {g}
                      </label>
                    ))}
                  </div>
                </div>
                <Field label="Calibrator (control) group">
                  <select className="input" value={settings.calibratorGroup} onChange={(e) => setSettings({ ...settings, calibratorGroup: e.target.value })}>
                    {groups.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </Field>
                {settings.method === "pfaffl" && genes.length > 0 && (
                  <div>
                    <div className="label">Amplification efficiency (%)</div>
                    <div className="grid grid-cols-2 gap-2">
                      {genes.map((g) => (
                        <Field key={g} label={g}>
                          <NumberInput
                            value={((settings.efficiencies[g] ?? 2) - 1) * 100}
                            step={1}
                            onChange={(v) => setSettings({ ...settings, efficiencies: { ...settings.efficiencies, [g]: 1 + (Number.isFinite(v) ? v : 100) / 100 } })}
                          />
                        </Field>
                      ))}
                    </div>
                    <button className="mt-1 text-xs text-brand-600 underline" onClick={() => switchMode("efficiency")}>
                      Work out efficiency from a dilution series
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Max Ct">
                    <NumberInput value={settings.ctCutoff} step={0.5} onChange={(v) => setSettings({ ...settings, ctCutoff: v })} />
                  </Field>
                  <Field label="Max replicate SD">
                    <NumberInput value={settings.replicateSdLimit} step={0.1} onChange={(v) => setSettings({ ...settings, replicateSdLimit: v })} />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={settings.excludeHighCt} onChange={(e) => setSettings({ ...settings, excludeHighCt: e.target.checked })} />
                  Exclude wells above max Ct
                </label>
              </div>
            </div>

            {needsGroups && samples.length > 0 && (
              <div className="card">
                <h3 className="text-sm font-semibold">Assign samples to groups</h3>
                <p className="mb-3 text-xs text-muted">
                  Your file has no Group column, so each sample is its own group. Type a group name for each biological
                  replicate (for example Control or Treated) to get group means and p-values.
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {samples.map((s) => (
                    <Field key={s} label={s}>
                      <input className="input" value={groupOverride[s] ?? ""} placeholder={s} onChange={(e) => setGroupOverride({ ...groupOverride, [s]: e.target.value })} />
                    </Field>
                  ))}
                </div>
              </div>
            )}

            {mode === "learn" && <LearnNotes />}
            {result && <Results result={result} settings={settings} sim={mode === "learn" ? sim : undefined} />}
            {!result && mode === "data" && (
              <div className="card text-sm text-muted">
                Paste or open a Ct table to begin, or try <button className="text-brand-600 underline" onClick={() => switchMode("learn")}>Simulate and learn</button>.
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Results({ result, settings, sim }: { result: ReturnType<typeof analyze>; settings: AnalysisSettings; sim?: SimulationSettings }) {
  const exportCsv = () =>
    toCsv([
      ["Gene", "Group", "n", "Mean dCt", "Fold change", "Fold -SD", "Fold +SD", "Mean log2 fold", "SD log2", "p (Welch vs calibrator)"],
      ...result.groups.map((g) => [g.gene, g.group, g.n, f2(g.meanDeltaCt), g.fold.toFixed(4), f2(g.foldLow), f2(g.foldHigh), g.meanLog2.toFixed(4), f2(g.sdLog2), fmtP(g.p)]),
      [],
      ["Sample", "Group", "Gene", "Ct target", "Ct reference", "dCt", "ddCt", "Relative quantity"],
      ...result.samples.map((s) => [s.sample, s.group, s.gene, s.ctTarget.toFixed(3), s.ctReference.toFixed(3), s.deltaCt.toFixed(3), s.deltaDeltaCt.toFixed(3), s.ratio.toFixed(4)]),
    ]);
  return (
    <div className="space-y-6">
      {result.warnings.map((w) => (
        <div key={w} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{w}</div>
      ))}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Results</h2>
        <button className="btn-secondary text-xs" onClick={() => downloadText("qpcr_results.csv", exportCsv(), "text/csv")}>
          Download results CSV
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.targetGenes.map((g) => (
          <FoldChart
            key={g}
            gene={g}
            groups={result.groups.filter((x) => x.gene === g)}
            samples={result.samples.filter((x) => x.gene === g)}
            truth={sim?.targets.find((t) => t.gene === g)?.foldChange}
          />
        ))}
      </div>
      <p className="text-xs text-muted">
        Bars: mean fold change versus {settings.calibratorGroup} (grey). Whiskers: ±1 SD of biological replicates. Circles:
        individual samples. Stars: Welch t-test on log₂ values (* p &lt; 0.05, ** p &lt; 0.01, *** p &lt; 0.001), not corrected
        for multiple comparisons.{sim && " Dashed line: the true fold change used to simulate the data."}
      </p>

      <div className="card overflow-x-auto">
        <h3 className="mb-2 text-sm font-semibold">Group summary</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Gene</th>
              <th>Group</th>
              <th className="text-right">n</th>
              <th className="text-right">Mean ΔCt</th>
              <th className="text-right">Fold change</th>
              <th className="text-right">Range (±SD)</th>
              <th className="text-right">p</th>
            </tr>
          </thead>
          <tbody>
            {result.groups.map((g) => (
              <tr key={g.gene + g.group}>
                <td className="font-medium">{g.gene}</td>
                <td>{g.group}{g.isCalibrator && <span className="text-muted"> (calibrator)</span>}</td>
                <td className="text-right tabular-nums">{g.n}</td>
                <td className="text-right tabular-nums">{f2(g.meanDeltaCt)}</td>
                <td className="text-right font-semibold tabular-nums">{g.fold.toFixed(2)}</td>
                <td className="text-right tabular-nums">{Number.isFinite(g.foldLow) ? `${f2(g.foldLow)}–${f2(g.foldHigh)}` : "—"}</td>
                <td className="text-right tabular-nums">{g.isCalibrator ? "" : fmtP(g.p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="card">
        <summary className="cursor-pointer text-sm font-semibold">Per-sample values ({result.samples.length})</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Sample</th>
                <th>Group</th>
                <th>Gene</th>
                <th className="text-right">Ct target</th>
                <th className="text-right">Ct ref.</th>
                <th className="text-right">ΔCt</th>
                <th className="text-right">ΔΔCt</th>
                <th className="text-right">Rel. quantity</th>
              </tr>
            </thead>
            <tbody>
              {result.samples.map((s) => (
                <tr key={s.sample + s.gene}>
                  <td>{s.sample}</td>
                  <td>{s.group}</td>
                  <td>{s.gene}</td>
                  <td className="text-right tabular-nums">{f2(s.ctTarget)}</td>
                  <td className="text-right tabular-nums">{f2(s.ctReference)}</td>
                  <td className="text-right tabular-nums">{f2(s.deltaCt)}</td>
                  <td className="text-right tabular-nums">{f2(s.deltaDeltaCt)}</td>
                  <td className="text-right tabular-nums">{s.ratio.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="card" open={result.replicates.some((r) => r.flags.some((f) => f !== "single replicate"))}>
        <summary className="cursor-pointer text-sm font-semibold">
          Technical replicates and quality flags ({result.replicates.filter((r) => r.flags.length).length} flagged)
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Sample</th>
                <th>Gene</th>
                <th>Cts used</th>
                <th className="text-right">Mean</th>
                <th className="text-right">SD</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {result.replicates.map((r) => (
                <tr key={r.sample + r.gene} className={r.flags.some((f) => f !== "single replicate") ? "bg-amber-50" : ""}>
                  <td>{r.sample}</td>
                  <td>{r.gene}</td>
                  <td className="font-mono text-xs">{r.cts.map((c) => c.toFixed(2)).join(", ")}</td>
                  <td className="text-right tabular-nums">{f2(r.meanCt)}</td>
                  <td className="text-right tabular-nums">{f2(r.sd)}</td>
                  <td className="text-xs text-amber-900">{r.flags.join("; ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function SimulationPanel({ sim, setSim, onExport }: { sim: SimulationSettings; setSim: (s: SimulationSettings) => void; onExport: () => void }) {
  const setTarget = (i: number, k: "foldChange" | "efficiencyPct" | "baseCt", v: number) =>
    setSim({ ...sim, targets: sim.targets.map((t, j) => (j === i ? { ...t, [k]: v } : t)) });
  return (
    <div className="card space-y-4">
      <div>
        <h3 className="text-sm font-semibold">Simulated experiment</h3>
        <p className="text-xs text-muted">
          A virtual plate: {sim.controlGroup} versus {sim.treatedGroup}, reference gene {sim.referenceGene}. Change the true
          biology and the noise, and see how well the calculation recovers it.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Target gene</th>
              <th>True fold change</th>
              <th>Efficiency %</th>
              <th>Baseline Ct</th>
            </tr>
          </thead>
          <tbody>
            {sim.targets.map((t, i) => (
              <tr key={t.gene}>
                <td className="font-medium">{t.gene}</td>
                <td><NumberInput value={t.foldChange} step={0.25} min={0.01} onChange={(v) => setTarget(i, "foldChange", v > 0 ? v : 1)} /></td>
                <td><NumberInput value={t.efficiencyPct} step={5} onChange={(v) => setTarget(i, "efficiencyPct", v)} /></td>
                <td><NumberInput value={t.baseCt} step={0.5} onChange={(v) => setTarget(i, "baseCt", v)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Biological reps">
          <NumberInput value={sim.bioReps} min={1} max={30} onChange={(v) => setSim({ ...sim, bioReps: Math.max(1, Math.min(30, Math.round(v) || 1)) })} />
        </Field>
        <Field label="Technical reps">
          <NumberInput value={sim.techReps} min={1} max={6} onChange={(v) => setSim({ ...sim, techReps: Math.max(1, Math.min(6, Math.round(v) || 1)) })} />
        </Field>
        <Field label="Biological SD (Ct)">
          <NumberInput value={sim.bioSd} step={0.05} min={0} onChange={(v) => setSim({ ...sim, bioSd: Math.max(0, v || 0) })} />
        </Field>
        <Field label="Pipetting SD (Ct)">
          <NumberInput value={sim.techSd} step={0.05} min={0} onChange={(v) => setSim({ ...sim, techSd: Math.max(0, v || 0) })} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => setSim({ ...sim, seed: Math.floor(Math.random() * 1e9) })}>
          Run a new experiment
        </button>
        <button className="btn-secondary" onClick={onExport}>Download simulated Ct data</button>
        <button className="btn-secondary" onClick={() => setSim(DEFAULT_SIMULATION)}>Reset</button>
      </div>
    </div>
  );
}

function LearnNotes() {
  return (
    <Callout title="How ΔΔCt works">
      Each PCR cycle roughly doubles the DNA, so a sample that crosses the threshold one cycle earlier started with about
      twice as much template. First, <strong>ΔCt</strong> = Ct(target) − Ct(reference gene) corrects for how much RNA went
      into each well. Then <strong>ΔΔCt</strong> = ΔCt(sample) − mean ΔCt(control) compares with the control group, and fold
      change = 2<sup>−ΔΔCt</sup>. Things to try: set a target&apos;s efficiency to 85 % and watch the Livak result drift
      from the true value, then switch the method to Pfaffl and enter 85 % to correct it. Raise the biological SD or drop to
      2 replicates and see the p-value become unreliable.
    </Callout>
  );
}

function EfficiencyTool() {
  const [text, setText] = useState("Quantity,Ct\n100000,15.1\n10000,18.5\n1000,21.8\n100,25.2\n10,28.6");
  const points = useMemo(() => {
    const rows = text.split(/\r?\n/).map((l) => l.split(/[,\t;]/).map((x) => x.trim()));
    return rows.map((r) => ({ quantity: parseFloat(r[0]), ct: parseFloat(r[1]) })).filter((p) => Number.isFinite(p.quantity) && Number.isFinite(p.ct));
  }, [text]);
  const sc = standardCurve(points);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="card space-y-3">
        <h3 className="text-sm font-semibold">Standard curve from a dilution series</h3>
        <p className="text-xs text-muted">One row per well: starting quantity (any unit, or dilution factor such as 1, 0.1, 0.01) and Ct. Replicates can be separate rows. At least three dilutions are needed.</p>
        <textarea className="input seq h-48" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      </div>
      <div className="card space-y-3">
        {sc ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-line px-3 py-2">
                <div className="text-xs text-muted">Efficiency</div>
                <div className="text-2xl font-semibold tabular-nums">{sc.efficiencyPct.toFixed(1)} %</div>
                <div className="text-xs text-muted">E = {sc.amplificationFactor.toFixed(3)}</div>
              </div>
              <div className="rounded-lg border border-line px-3 py-2">
                <div className="text-xs text-muted">Slope / R²</div>
                <div className="text-2xl font-semibold tabular-nums">{sc.slope.toFixed(3)}</div>
                <div className="text-xs text-muted">R² = {sc.r2.toFixed(4)}</div>
              </div>
            </div>
            <p className="text-sm">
              {sc.efficiencyPct >= 90 && sc.efficiencyPct <= 110 && sc.r2 >= 0.98
                ? "✓ Within the usual acceptance range (90–110 %, R² ≥ 0.98)."
                : "⚠ Outside the usual acceptance range (90–110 %, R² ≥ 0.98). Check dilutions, primer design or inhibitors."}
            </p>
            <p className="text-xs text-muted">
              Efficiency = 10<sup>−1/slope</sup> − 1. A perfect doubling each cycle gives a slope of −3.32. Enter this
              efficiency for the gene in Pfaffl mode.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">Enter at least three different quantities.</p>
        )}
      </div>
    </div>
  );
}
