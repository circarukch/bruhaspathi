"use client";

import type { GroupResult, SampleResult } from "@/lib/bio/qpcr";

/** Small multiple: one panel per target gene, bars = mean log2 fold per group, whiskers = ±SD, dots = samples. */
export function FoldChart({ gene, groups, samples, truth }: { gene: string; groups: GroupResult[]; samples: SampleResult[]; truth?: number }) {
  const W = 320;
  const H = 220;
  const m = { top: 24, right: 12, bottom: 36, left: 44 };
  const pw = W - m.left - m.right;
  const ph = H - m.top - m.bottom;
  const vals = [
    0,
    ...groups.flatMap((g) => [g.meanLog2 - (g.sdLog2 || 0), g.meanLog2 + (g.sdLog2 || 0)]),
    ...samples.map((s) => s.log2Ratio),
    ...(truth ? [Math.log2(truth)] : []),
  ].filter(Number.isFinite);
  let lo = Math.floor(Math.min(...vals));
  let hi = Math.ceil(Math.max(...vals));
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const y = (v: number) => m.top + ((hi - v) / (hi - lo)) * ph;
  const band = pw / Math.max(1, groups.length);
  const barW = Math.min(44, band * 0.5);
  const step = hi - lo > 8 ? 2 : 1;
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += step) ticks.push(t);
  const foldLabel = (t: number) => (t >= 0 ? `${2 ** t}` : `1/${2 ** -t}`);

  return (
    <figure className="rounded-lg border border-line bg-white p-2">
      <figcaption className="px-1 text-sm font-semibold">{gene}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Fold change of ${gene} by group`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.left} x2={W - m.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--color-muted)" : "var(--color-line)"} strokeWidth={t === 0 ? 1 : 1} />
            <text x={m.left - 6} y={y(t) + 4} fontSize={10} textAnchor="end" fill="var(--color-muted)">
              {foldLabel(t)}
            </text>
          </g>
        ))}
        <text x={10} y={m.top + ph / 2} fontSize={10} fill="var(--color-muted)" transform={`rotate(-90 10 ${m.top + ph / 2})`} textAnchor="middle">
          fold change (log₂ scale)
        </text>
        {truth !== undefined && (
          <g>
            <line x1={m.left} x2={W - m.right} y1={y(Math.log2(truth))} y2={y(Math.log2(truth))} stroke="var(--color-series-2)" strokeDasharray="4 3" strokeWidth={1.5} />
            <text x={m.left + 4} y={y(Math.log2(truth)) - 4} fontSize={10} textAnchor="start" fill="var(--color-ink)">
              true {truth}×
            </text>
          </g>
        )}
        {groups.map((g, i) => {
          const cx = m.left + band * i + band / 2;
          const top = Math.min(y(0), y(g.meanLog2));
          const h = Math.max(1, Math.abs(y(g.meanLog2) - y(0)));
          const pts = samples.filter((s) => s.group === g.group);
          return (
            <g key={g.group}>
              <title>
                {`${g.group}: ${g.fold.toFixed(2)}-fold` +
                  (Number.isFinite(g.foldLow) ? ` (${g.foldLow.toFixed(2)}–${g.foldHigh.toFixed(2)})` : "") +
                  `, n = ${g.n}` +
                  (g.p !== null ? `, p = ${g.p < 0.001 ? "<0.001" : g.p.toFixed(3)}` : "")}
              </title>
              <rect x={cx - band / 2} y={m.top} width={band} height={ph} fill="transparent" />
              <rect
                x={cx - barW / 2}
                y={top}
                width={barW}
                height={h}
                rx={3}
                fill={g.isCalibrator ? "var(--color-chart-neutral)" : "var(--color-series-1)"}
                opacity={0.85}
              />
              {Number.isFinite(g.sdLog2) && (
                <g stroke="var(--color-ink)" strokeWidth={1.5}>
                  <line x1={cx} x2={cx} y1={y(g.meanLog2 - g.sdLog2)} y2={y(g.meanLog2 + g.sdLog2)} />
                  <line x1={cx - 6} x2={cx + 6} y1={y(g.meanLog2 - g.sdLog2)} y2={y(g.meanLog2 - g.sdLog2)} />
                  <line x1={cx - 6} x2={cx + 6} y1={y(g.meanLog2 + g.sdLog2)} y2={y(g.meanLog2 + g.sdLog2)} />
                </g>
              )}
              {pts.map((p, k) => (
                <circle
                  key={p.sample}
                  cx={cx + barW / 2 + 8 + (k % 3) * 5}
                  cy={y(p.log2Ratio)}
                  r={3.5}
                  fill="white"
                  stroke="var(--color-ink)"
                  strokeWidth={1.25}
                />
              ))}
              <text x={cx} y={H - m.bottom + 14} fontSize={11} textAnchor="middle" fill="var(--color-ink)">
                {g.group.length > 14 ? g.group.slice(0, 13) + "…" : g.group}
              </text>
              <text x={cx} y={H - m.bottom + 27} fontSize={10} textAnchor="middle" fill="var(--color-muted)">
                {g.fold.toFixed(2)}×{g.p !== null ? (g.p < 0.001 ? " ***" : g.p < 0.01 ? " **" : g.p < 0.05 ? " *" : "") : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
