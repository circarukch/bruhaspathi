"use client";

import { useRef, useState, type ReactNode } from "react";

export function Disclaimer() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <span aria-hidden="true">⚠</span>
      <span>
        <strong>For research and education only. Not for diagnostic use.</strong> Results must be checked by a qualified
        person before they inform any decision. Files are processed in your browser and are never uploaded.
      </span>
    </div>
  );
}

export function ToolHeader({ title, intro, children }: { title: string; intro: string; children?: ReactNode }) {
  return (
    <div className="border-b border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">{intro}</p>
        <div className="mt-4">
          <Disclaimer />
        </div>
        {children}
      </div>
    </div>
  );
}

export function ModeTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint?: string }[];
}) {
  return (
    <div role="tablist" className="inline-flex rounded-lg border border-line bg-white p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          title={o.hint}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${
            value === o.value ? "bg-brand-600 text-white" : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Reads a local file as text. Nothing is uploaded. */
export function FileLoader({
  accept,
  onText,
  label = "Open a file",
}: {
  accept: string;
  onText: (text: string, name: string) => void;
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const read = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) {
      alert("File is larger than 50 MB.");
      return;
    }
    f.text().then((t) => onText(t, f.name));
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        read(e.dataTransfer.files[0]);
      }}
      className={`flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-sm ${
        drag ? "border-brand-500 bg-brand-50" : "border-line bg-white"
      }`}
    >
      <button type="button" className="btn-secondary" onClick={() => ref.current?.click()}>
        {label}
      </button>
      <span className="text-muted">or drop it here ({accept})</span>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary px-2 py-1 text-xs"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function downloadText(filename: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function NumberInput({
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <input
      type="number"
      className="input tabular-nums"
      value={Number.isFinite(value) ? value : ""}
      step={step}
      min={min}
      max={max}
      onChange={(e) => onChange(e.target.value === "" ? NaN : parseFloat(e.target.value))}
    />
  );
}

export function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm">
      <div className="font-semibold text-brand-900">{title}</div>
      <div className="mt-1 text-brand-900/80">{children}</div>
    </div>
  );
}
