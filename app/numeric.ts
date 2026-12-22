import { evaluate, type Analyte } from "./tea-data";

export type SampleKind = "QC" | "Patient";

export type RangeSide = "below" | "above";

/** Where a value sits against the reportable limits; null = in range. A value
 *  exactly at a limit is in range, and an undocumented limit screens nothing. */
export function rangeSide(v: number, a: Analyte): RangeSide | null {
  if (a.lowLimit != null && v < a.lowLimit) return "below";
  if (a.highLimit != null && v > a.highLimit) return "above";
  return null;
}

// excluded: both results are off the same end of the range, nothing to compare.
// undetermined: one result is out of range and the pair may or may not be within TEa.
export type PairOutcome = "pass" | "fail" | "excluded" | "undetermined";

export function judgePair(
  oldVal: number,
  newVal: number,
  a: Analyte
): PairOutcome {
  const o = rangeSide(oldVal, a);
  const n = rangeSide(newVal, a);
  if (!o && !n) return evaluate(oldVal, newVal, a) ? "pass" : "fail";
  if (o && n) return o === n ? "excluded" : "fail";
  // One value out of range: use the limit it crossed, which is the smallest
  // difference the pair can have. If even that is over TEa, the pair fails.
  const clamp = (v: number, side: RangeSide | null) =>
    side === "below" ? a.lowLimit! : side === "above" ? a.highLimit! : v;
  return evaluate(clamp(oldVal, o), clamp(newVal, n), a)
    ? "undetermined"
    : "fail";
}

export interface NumericOutcome {
  kind: SampleKind;
  outcome: PairOutcome;
  pctDiff: number;
  /** Side of the old-lot result; for an excluded pair both results share it. */
  oldSide: RangeSide | null;
}

// passing, failing, the QC and patient totals, ptFailRate and worst cover
// comparable pairs only (outcome pass or fail).
export interface NumericSummary {
  total: number; // every evaluated pair, comparable or not
  passing: number;
  failing: number;
  qcTotal: number;
  qcPass: number;
  ptTotal: number;
  ptPass: number;
  ptFailRate: number; // 0 when no comparable patient rows
  worst: number;
  qcExcluded: number;
  ptExcluded: number;
  excludedBelow: number;
  excludedAbove: number;
  qcUndetermined: number;
  ptUndetermined: number;
  overall: "PASS" | "FAIL" | "REVIEW";
  reason:
    | "ok"
    | "qc"
    | "patients-over"
    | "patients-some"
    | "none-comparable"
    | "no-comparable-patients"
    | "range";
}

export const PATIENT_FAIL_TOLERANCE = 0.2;

// QC must be within TEa at every level: any QC failure fails the lot.
// Patients keep the existing tolerance: up to 20% failing is REVIEW, more is FAIL.
// A pair that could not be settled, or a QC pair that could not be compared,
// never allows PASS. Excluded patient pairs do not block it as long as at least
// one patient pair was comparable.
export function summarizeNumeric(rows: NumericOutcome[]): NumericSummary | null {
  if (rows.length === 0) return null;
  const count = (kind: SampleKind, outcome: PairOutcome) =>
    rows.filter((r) => r.kind === kind && r.outcome === outcome).length;
  const qcPass = count("QC", "pass");
  const qcFail = count("QC", "fail");
  const ptPass = count("Patient", "pass");
  const ptFail = count("Patient", "fail");
  const qcExcluded = count("QC", "excluded");
  const ptExcluded = count("Patient", "excluded");
  const qcUndetermined = count("QC", "undetermined");
  const ptUndetermined = count("Patient", "undetermined");
  const excludedBelow = rows.filter(
    (r) => r.outcome === "excluded" && r.oldSide === "below"
  ).length;
  const qcTotal = qcPass + qcFail;
  const ptTotal = ptPass + ptFail;
  const ptFailRate = ptTotal ? ptFail / ptTotal : 0;
  let overall: NumericSummary["overall"] = "PASS";
  let reason: NumericSummary["reason"] = "ok";
  if (qcFail > 0) { overall = "FAIL"; reason = "qc"; }
  else if (ptFailRate > PATIENT_FAIL_TOLERANCE) { overall = "FAIL"; reason = "patients-over"; }
  else if (ptFail > 0) { overall = "REVIEW"; reason = "patients-some"; }
  else if (qcTotal + ptTotal === 0) { overall = "REVIEW"; reason = "none-comparable"; }
  else if (ptExcluded > 0 && ptTotal === 0) { overall = "REVIEW"; reason = "no-comparable-patients"; }
  else if (qcExcluded + qcUndetermined + ptUndetermined > 0) { overall = "REVIEW"; reason = "range"; }
  return {
    total: rows.length,
    passing: qcPass + ptPass,
    failing: qcFail + ptFail,
    qcTotal,
    qcPass,
    ptTotal,
    ptPass,
    ptFailRate,
    worst: rows.reduce(
      (m, r) =>
        r.outcome === "pass" || r.outcome === "fail"
          ? Math.max(m, r.pctDiff)
          : m,
      0
    ),
    qcExcluded,
    ptExcluded,
    excludedBelow,
    excludedAbove: qcExcluded + ptExcluded - excludedBelow,
    qcUndetermined,
    ptUndetermined,
    overall,
    reason,
  };
}

// Sample selector values shared by both tables.
export const SAMPLE_OPTIONS = ["QC L1", "QC L2", "QC L3", "Patient"] as const;
export type SampleLabel = (typeof SAMPLE_OPTIONS)[number];

export function sampleKind(label: string): SampleKind {
  return label.startsWith("QC") ? "QC" : "Patient";
}

// Default label for row i of an analyte with n QC levels: QC L1..Ln, then Patient.
export function defaultSample(i: number, qcLevels: number): SampleLabel {
  const n = Math.max(0, Math.min(3, qcLevels));
  return i < n ? (SAMPLE_OPTIONS[i] as SampleLabel) : "Patient";
}
