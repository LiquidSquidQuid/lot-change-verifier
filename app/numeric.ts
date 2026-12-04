export type SampleKind = "QC" | "Patient";

export interface NumericOutcome {
  kind: SampleKind;
  pass: boolean;
  pctDiff: number;
}

export interface NumericSummary {
  total: number;
  passing: number;
  failing: number;
  qcTotal: number;
  qcPass: number;
  ptTotal: number;
  ptPass: number;
  ptFailRate: number; // 0 when no patient rows
  worst: number;
  overall: "PASS" | "FAIL" | "REVIEW";
  reason: "ok" | "qc" | "patients-over" | "patients-some";
}

export const PATIENT_FAIL_TOLERANCE = 0.2;

// QC must be within TEa at every level: any QC failure fails the lot.
// Patients keep the existing tolerance: up to 20% failing is REVIEW, more is FAIL.
export function summarizeNumeric(rows: NumericOutcome[]): NumericSummary | null {
  if (rows.length === 0) return null;
  const qc = rows.filter((r) => r.kind === "QC");
  const pt = rows.filter((r) => r.kind === "Patient");
  const qcPass = qc.filter((r) => r.pass).length;
  const ptPass = pt.filter((r) => r.pass).length;
  const qcFail = qc.length - qcPass;
  const ptFail = pt.length - ptPass;
  const ptFailRate = pt.length ? ptFail / pt.length : 0;
  let overall: NumericSummary["overall"] = "PASS";
  let reason: NumericSummary["reason"] = "ok";
  if (qcFail > 0) { overall = "FAIL"; reason = "qc"; }
  else if (ptFailRate > PATIENT_FAIL_TOLERANCE) { overall = "FAIL"; reason = "patients-over"; }
  else if (ptFail > 0) { overall = "REVIEW"; reason = "patients-some"; }
  return {
    total: rows.length,
    passing: qcPass + ptPass,
    failing: qcFail + ptFail,
    qcTotal: qc.length,
    qcPass,
    ptTotal: pt.length,
    ptPass,
    ptFailRate,
    worst: rows.reduce((m, r) => Math.max(m, r.pctDiff), 0),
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
