import { evaluate, type Analyte } from "./tea-data";
import { isInvalidEntry, parseNum } from "./entry";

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

// QC is held to 2 SD of the 30-day mean first, then to TEa.
// over-sd / over-tea: needs further evaluation, not an automatic failure.
export type QcOutcome =
  | "pass"
  | "over-sd"
  | "over-tea"
  | "excluded"
  | "undetermined";

export type NumericOutcome = (
  | { kind: "QC"; outcome: QcOutcome }
  | { kind: "Patient"; outcome: PairOutcome }
) & {
  pctDiff: number;
  /** Side of the old-lot result; for an excluded pair both results share it. */
  oldSide: RangeSide | null;
}

// The QC and patient totals, ptFailRate and worst cover comparable results
// only (not excluded or undetermined).
export interface NumericSummary {
  total: number; // every evaluated result, comparable or not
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

// Only patients can fail a lot. A QC level outside 2 SD or TEa needs further
// evaluation, so it makes the lot REVIEW unless the patients already fail it.
// Patients keep the existing tolerance: up to 20% failing is REVIEW, more is FAIL.
// A pair that could not be settled, or a QC pair that could not be compared,
// never allows PASS. Excluded patient pairs do not block it as long as at least
// one patient pair was comparable.
export function summarizeNumeric(rows: NumericOutcome[]): NumericSummary | null {
  if (rows.length === 0) return null;
  const count = (kind: SampleKind, outcome: PairOutcome | QcOutcome) =>
    rows.filter((r) => r.kind === kind && r.outcome === outcome).length;
  const qcPass = count("QC", "pass");
  const qcOut = count("QC", "over-sd") + count("QC", "over-tea");
  const ptPass = count("Patient", "pass");
  const ptFail = count("Patient", "fail");
  const qcExcluded = count("QC", "excluded");
  const ptExcluded = count("Patient", "excluded");
  const qcUndetermined = count("QC", "undetermined");
  const ptUndetermined = count("Patient", "undetermined");
  const excludedBelow = rows.filter(
    (r) => r.outcome === "excluded" && r.oldSide === "below"
  ).length;
  const qcTotal = qcPass + qcOut;
  const ptTotal = ptPass + ptFail;
  const ptFailRate = ptTotal ? ptFail / ptTotal : 0;
  let overall: NumericSummary["overall"] = "PASS";
  let reason: NumericSummary["reason"] = "ok";
  if (ptFailRate > PATIENT_FAIL_TOLERANCE) { overall = "FAIL"; reason = "patients-over"; }
  else if (qcOut > 0) { overall = "REVIEW"; reason = "qc"; }
  else if (ptFail > 0) { overall = "REVIEW"; reason = "patients-some"; }
  else if (qcTotal + ptTotal === 0) { overall = "REVIEW"; reason = "none-comparable"; }
  else if (ptExcluded > 0 && ptTotal === 0) { overall = "REVIEW"; reason = "no-comparable-patients"; }
  else if (qcExcluded + qcUndetermined + ptUndetermined > 0) { overall = "REVIEW"; reason = "range"; }
  return {
    total: rows.length,
    qcTotal,
    qcPass,
    ptTotal,
    ptPass,
    ptFailRate,
    worst: rows.reduce(
      (m, r) =>
        r.outcome === "excluded" || r.outcome === "undetermined"
          ? m
          : Math.max(m, r.pctDiff),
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

// === QC levels ===
// Old lot: one 30-day mean and SD per level. New lot: three replicates.

export const QC_FIELDS = ["mean", "sd", "rep1", "rep2", "rep3"] as const;
export type QcField = (typeof QC_FIELDS)[number];
/** One QC level as typed. */
export type QcRow = Record<QcField, string>;

export const emptyQcRow = (): QcRow => ({
  mean: "",
  sd: "",
  rep1: "",
  rep2: "",
  rep3: "",
});

export interface QcScore {
  status: "scored";
  newMean: number;
  pctDiff: number;
  absDiff: number;
  /** Signed (new mean - 30-day mean) / SD. */
  sdDiff: number;
  outcome: QcOutcome;
  /** Side of the 30-day mean. */
  oldSide: RangeSide | null;
  /** The 30-day mean or any replicate is outside the reportable range. */
  outOfRange: boolean;
}

export type QcResult =
  | { status: "empty" }
  | { status: "invalid" }
  | { status: "incomplete"; needs: "mean" | "sd" | "reps"; reps: number }
  | QcScore;

/** Decimal places in a number as typed. */
export function decimals(s: string): number {
  const t = s.trim();
  const dot = t.indexOf(".");
  return dot < 0 ? 0 : t.length - dot - 1;
}

// Mean of the replicates as typed. Summing whole numbers keeps binary rounding
// out of the total: 1.1 + 1.2 + 1.3 gives 1.2, not 1.2000000000000002, which
// would put a level sitting exactly at its limit over it.
function meanOf(reps: string[]): number {
  const scale = 10 ** Math.max(...reps.map(decimals));
  const scaled = reps.map((r) => Math.round(Number(r) * scale));
  const sum = scaled.reduce((a, b) => a + b, 0);
  return scaled.every(Number.isSafeInteger) && Number.isSafeInteger(sum)
    ? sum / (scale * reps.length)
    : reps.reduce((a, r) => a + Number(r), 0) / reps.length;
}

export const QC_SD_LIMIT = 2;

export function evaluateQc(r: QcRow, a: Analyte): QcResult {
  if (QC_FIELDS.every((f) => r[f].trim() === "")) return { status: "empty" };
  const sd = parseNum(r.sd);
  if (QC_FIELDS.some((f) => isInvalidEntry(r[f])) || (sd !== null && sd <= 0))
    return { status: "invalid" };
  const mean = parseNum(r.mean);
  const repText = [r.rep1, r.rep2, r.rep3];
  const reps = repText.map(parseNum).filter((v): v is number => v !== null);
  if (mean === null || sd === null || reps.length < 3)
    return {
      status: "incomplete",
      needs: mean === null ? "mean" : sd === null ? "sd" : "reps",
      reps: reps.length,
    };

  const newMean = meanOf(repText);
  const absDiff = Math.abs(newMean - mean);
  // Exactly 2 SD is within. The slack only absorbs binary rounding (0.5 - 0.3
  // against 2 x 0.1); it is far below any difference that can be typed.
  const limit = QC_SD_LIMIT * sd;
  const slack = 1e-12 * Math.max(Math.abs(mean), Math.abs(newMean), limit);
  const sides = reps.map((v) => rangeSide(v, a));
  // A mean that mixes in-range and out-of-range replicates (or both ends of
  // the range) is not a real average, so it cannot settle the level.
  const mixed = sides.some((s) => s !== sides[0]);
  const oldSide = rangeSide(mean, a);
  const outOfRange = oldSide !== null || sides.some((s) => s !== null);
  const tea = mixed ? "undetermined" : judgePair(mean, newMean, a);
  let outcome: QcOutcome;
  if (tea === "undetermined" || tea === "excluded") outcome = tea;
  // Off the reportable range the SD distance is not real; TEa settled it.
  else if (!outOfRange && absDiff > limit + slack) outcome = "over-sd";
  else outcome = tea === "fail" ? "over-tea" : "pass";
  return {
    status: "scored",
    newMean,
    pctDiff:
      mean !== 0 ? Math.abs((newMean - mean) / mean) : newMean === 0 ? 0 : 1,
    absDiff,
    sdDiff: (newMean - mean) / sd,
    outcome,
    oldSide,
    outOfRange,
  };
}

// Sessions saved before QC had its own table held QC as "QC Ln" old/new rows.
// Splits them into QC levels and patient rows. A row that does not fit (level
// not run for this analyte, a second 30-day mean, a fourth replicate) is dropped.
export function migratePairedRows(
  rows: { sample: SampleLabel; old: string; new: string }[],
  qcLevels: number
): { qcRows: QcRow[]; rows: { old: string; new: string }[] } {
  const qcRows = Array.from({ length: qcLevels }, emptyQcRow);
  const patients: { old: string; new: string }[] = [];
  for (const r of rows) {
    if (sampleKind(r.sample) === "Patient") {
      patients.push({ old: r.old, new: r.new });
      continue;
    }
    const q = qcRows[Number(r.sample.slice(-1)) - 1];
    if (!q) continue;
    const old = r.old.trim();
    if (old !== "") {
      const n = parseNum(old);
      if (q.mean === "") q.mean = old;
      else if (q.mean !== old && (n === null || n !== parseNum(q.mean)))
        continue;
    }
    if (r.new.trim() === "") continue;
    const free = (["rep1", "rep2", "rep3"] as const).find((f) => q[f] === "");
    if (free) q[free] = r.new.trim();
  }
  return { qcRows, rows: patients };
}

// Sample selector values for the qualitative table.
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
