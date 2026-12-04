export type QualCall = "" | "POS" | "NEG";
export type QualKind = "Patient" | "QC";

export interface QualRow {
  kind: QualKind;
  sample?: string;
  old: QualCall;
  new: QualCall;
}

export interface QualSummary {
  total: number;
  agree: number;
  disagree: number;
  positives: number;
  negatives: number;
  patients: number;
  qcOnlySide: "positive" | "negative" | null;
  missingSide: "positive" | "negative" | "both" | null;
  overall: "PASS" | "FAIL" | "REVIEW";
}

export const QUAL_ROW_COUNT = 6;

export function emptyQualRows(): QualRow[] {
  return Array.from({ length: QUAL_ROW_COUNT }, () => ({
    kind: "Patient" as QualKind,
    old: "" as QualCall,
    new: "" as QualCall,
  }));
}

// A row counts once both lots have a call. Coverage is judged on the old-lot
// (known) call. PASS needs every pair to agree and at least one known positive
// and one known negative; any disagreement is FAIL; agreement with a side
// missing is REVIEW.
export function summarizeQualitative(rows: QualRow[]): QualSummary | null {
  const done = rows.filter((r) => r.old !== "" && r.new !== "");
  if (done.length === 0) return null;
  const agree = done.filter((r) => r.old === r.new).length;
  const disagree = done.length - agree;
  const pos = done.filter((r) => r.old === "POS");
  const neg = done.filter((r) => r.old === "NEG");
  const missingSide =
    pos.length === 0 && neg.length === 0
      ? "both"
      : pos.length === 0
        ? "positive"
        : neg.length === 0
          ? "negative"
          : null;
  const posQcOnly = pos.length > 0 && pos.every((r) => r.kind === "QC");
  const negQcOnly = neg.length > 0 && neg.every((r) => r.kind === "QC");
  const qcOnlySide = posQcOnly ? "positive" : negQcOnly ? "negative" : null;
  const overall = disagree > 0 ? "FAIL" : missingSide ? "REVIEW" : "PASS";
  return {
    total: done.length,
    agree,
    disagree,
    positives: pos.length,
    negatives: neg.length,
    patients: done.filter((r) => r.kind === "Patient").length,
    qcOnlySide,
    missingSide,
    overall,
  };
}
