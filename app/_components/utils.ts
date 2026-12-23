import type { Analyte } from "../tea-data";
import type React from "react";
import { createElement } from "react";
import { allowedRange } from "../entry";
import { decimals, type QcRow } from "../numeric";

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || !isFinite(v)) return "—";
  return (v * 100).toFixed(digits) + "%";
}

export function fmtNum(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs >= 100) return v.toFixed(1);
  if (abs >= 10) return v.toFixed(2);
  if (abs >= 1) return v.toFixed(2);
  return v.toFixed(3);
}

// Allowed-range label: both ends use one decimal more than the old-lot entry
// as typed (capped at 3), so adjacent rows stay consistent. When the old value
// is non-negative (a concentration), a negative lower bound is clamped to 0.
export function fmtRange(lo: number, hi: number, oldText: string): string {
  if (!isFinite(lo) || !isFinite(hi)) return "—";
  const d = Math.min(3, decimals(oldText) + 1);
  const low = Number(oldText) >= 0 && lo < 0 ? 0 : lo;
  return `${low.toFixed(d)} – ${hi.toFixed(d)}`;
}

// New-lot QC mean: one decimal more than the most precise replicate, max 4.
export function fmtQcMean(v: number, reps: string[]): string {
  return v.toFixed(Math.min(4, Math.max(...reps.map(decimals)) + 1));
}

// Signed difference in SDs without the unit, e.g. "+1.25".
export function fmtSdDiff(v: number): string {
  if (!isFinite(v)) return "—";
  const t = Math.abs(v).toFixed(2);
  return (Number(t) === 0 ? "" : v > 0 ? "+" : "−") + t;
}

// Keeps "TEa" in its real case inside text that CSS sets in capitals.
export function keepTEa(text: string): React.ReactNode {
  return text
    .split(/(TEa)/)
    .map((part, i) =>
      part === "TEa"
        ? createElement("span", { key: i, className: "keep-case" }, part)
        : part
    );
}

// Today's date in local time as YYYY-MM-DD (the value format of <input type="date">).
export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function highlightMatch(
  name: string,
  query: string
): React.ReactNode {
  if (!query) return name;
  const i = name.toLowerCase().indexOf(query.toLowerCase());
  if (i === -1) return name;
  return createElement(
    "span",
    null,
    name.slice(0, i),
    createElement("mark", null, name.slice(i, i + query.length)),
    name.slice(i + query.length)
  );
}

export function todayString(): string {
  return new Date()
    .toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
    })
    .toUpperCase();
}

function round(v: number, a: Analyte): string {
  const abs = Math.abs(v);
  let d = 1;
  if (abs < 1) d = 3;
  else if (abs < 10) d = 2;
  else if (abs < 100) d = 1;
  else d = 0;
  if (["mmol/L", "ng/dL", "ng/mL"].includes(a.units)) d = Math.max(d, 1);
  return v.toFixed(d);
}

function demoBase(a: Analyte): number {
  const baseMap: Record<string, number> = {
    Glucose: 95,
    Sodium: 138,
    Potassium: 4.1,
    Chloride: 102,
    "Calcium, Total": 9.4,
    Albumin: 4.0,
    Creatinine: 1.0,
    "BUN (Urea Nitrogen)": 14,
    "Cholesterol, Total": 180,
    "TSH (TSH3)": 2.1,
    "Hemoglobin A1c": 5.6,
    "Vitamin D, 25-OH": 32,
  };
  const base =
    baseMap[a.name] ?? (a.teaFixed ? Math.max(5, a.teaFixed * 8) : 50);
  // Keep demo values inside the reportable range.
  return a.highLimit != null && base * 1.5 > a.highLimit
    ? a.highLimit / 2
    : base;
}

function demoRng(a: Analyte): (i: number) => number {
  const seed = a.name.length * 7;
  return (i) => {
    const x = Math.sin(seed + i * 13) * 10000;
    return x - Math.floor(x);
  };
}

// One 30-day mean, SD and triplicate per QC level, all within 2 SD and TEa.
export function demoQcFor(a: Analyte): QcRow[] {
  const base = demoBase(a);
  const rng = demoRng(a);
  return Array.from({ length: a.qcLevels }, (_, i) => {
    const mean = round(base * [0.7, 1, 1.4][i], a);
    const range = allowedRange(Number(mean), a);
    const sd = range ? (range.hi - Number(mean)) / 5 : 0;
    const d = decimals(mean) + 1;
    const rep = (k: number) =>
      (Number(mean) + sd * 3 * (rng(200 + i * 10 + k) - 0.5)).toFixed(d);
    return {
      mean,
      sd: sd.toFixed(d),
      rep1: rep(0),
      rep2: rep(1),
      rep3: rep(2),
    };
  });
}

export function demoValuesFor(
  a: Analyte
): { old: string; new: string }[] {
  const base = demoBase(a);
  const rng = demoRng(a);

  return Array(8)
    .fill(null)
    .map((_, i) => {
      const old = base * (1 + (rng(i) - 0.5) * 0.4);
      const fail = rng(i + 100) < 0.18;
      const drift = fail
        ? ((a.teaPct ?? 0.15) * 1.4 + 0.02) * (rng(i + 50) > 0.5 ? 1 : -1)
        : (a.teaPct ?? 0.15) * 0.5 * (rng(i + 50) - 0.5);
      const fresh = old * (1 + drift);
      return { old: round(old, a), new: round(fresh, a) };
    })
    .concat([
      { old: "", new: "" },
      { old: "", new: "" },
    ]);
}
