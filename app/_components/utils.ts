import type { Analyte } from "../tea-data";
import type React from "react";
import { createElement } from "react";
import {
  allowedRange,
  decimals,
  emptyPatientRow,
  type PatientRow,
  type QcRow,
} from "../numeric";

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

/** A figure that is over its limit, with enough decimals to show that it is:
 *  20.04% against 20% reads 20.04%, not 20.0%. */
export function fmtOver(
  v: number,
  limit: number,
  fmt: (v: number) => string,
  scale = 1
): string {
  const text = fmt(v);
  if (parseFloat(text) > limit * scale) return text;
  const unit = text.replace(/[\d.]/g, "");
  for (let d = 2; d <= 6; d++) {
    const t = (v * scale).toFixed(d);
    if (Number(t) > limit * scale) return t + unit;
  }
  return text;
}

// Signed percent, e.g. "+3.2%".
export function fmtSignedPct(v: number, digits = 1): string {
  const t = fmtPct(Math.abs(v), digits);
  return (parseFloat(t) === 0 ? "" : v > 0 ? "+" : "−") + t;
}

// Allowed-range label. Ends use one decimal more than the old-lot entry (up to
// 3), or as many as the new-lot entry, and are rounded inward, so a value
// typed at that precision is inside the label exactly when it passes. When the
// old value is non-negative (a concentration), the low end stops at 0.
export function fmtRange(
  lo: number,
  hi: number,
  oldText: string,
  newText = ""
): string {
  if (!isFinite(lo) || !isFinite(hi)) return "—";
  const d = Math.min(
    8,
    Math.max(Math.min(3, decimals(oldText) + 1), decimals(newText))
  );
  const scale = 10 ** d;
  // Keeps an end that is a whole step from being pushed in by binary rounding.
  const slack = 1e-12 * Math.max(Math.abs(lo), Math.abs(hi));
  const low = Math.ceil((lo - slack) * scale) / scale;
  const high = Math.floor((hi + slack) * scale) / scale;
  return `${(Number(oldText) >= 0 ? Math.max(0, low) : low).toFixed(d)} – ${high.toFixed(d)}`;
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

// One 30-day mean, SD and triplicate per QC level, all within 2 SD.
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

export function demoValuesFor(a: Analyte): PatientRow[] {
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
      return {
        ...emptyPatientRow(),
        old: round(old, a),
        new: round(fresh, a),
      };
    })
    .concat([emptyPatientRow(), emptyPatientRow()]);
}
