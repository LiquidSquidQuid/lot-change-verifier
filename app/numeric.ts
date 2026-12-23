import type { Analyte } from "./tea-data";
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

// Relative slack for comparisons that must pass exactly at the limit. It only
// absorbs binary rounding (3.3 - 3.0 against 0.3) and is far below any
// difference that can be typed.
const SLACK = 1e-12;

// === Patient samples ===
// Each sample's difference is judged relative to the average of the two lots.

// The TEa parts that apply under the analyte's criterion. Where both apply,
// the greater allowance wins.
function teaParts(a: Analyte): { pct: number; fixed: number } {
  return {
    pct: a.criterion === "Fixed only" ? 0 : (a.teaPct ?? 0),
    fixed: a.criterion === "% only" ? 0 : (a.teaFixed ?? 0),
  };
}

interface Difference {
  /** Signed (new - old) / average of both. */
  pctDiff: number;
  /** Signed new - old. */
  diff: number;
  /** Signed share of TEa used; 1 or -1 is exactly at the limit, which passes. */
  ratio: number;
  /** Binary-rounding slack on ratio. */
  slack: number;
}

function differenceOf(oldVal: number, newVal: number, a: Analyte): Difference {
  const diff = newVal - oldVal;
  if (diff === 0) return { pctDiff: 0, diff, ratio: 0, slack: 0 };
  const size = Math.max(Math.abs(oldVal), Math.abs(newVal));
  // Average size, so values of opposite sign cannot average to zero.
  const avg = (Math.abs(oldVal) + Math.abs(newVal)) / 2;
  const { pct, fixed } = teaParts(a);
  const limit = Math.max(pct * avg, fixed);
  const slack = (SLACK * Math.max(size, limit)) / limit;
  const raw = diff / limit;
  const atLimit = Math.abs(Math.abs(raw) - 1) <= slack;
  return {
    pctDiff: diff / avg,
    diff,
    ratio: atLimit ? Math.sign(raw) : raw,
    slack,
  };
}

/** The new-lot values that pass for a given old-lot value. */
export function allowedRange(
  old: number,
  a: Analyte
): { lo: number; hi: number } | null {
  if (a.criterion === "Qualitative") return null;
  const { pct, fixed } = teaParts(a);
  // |new - old| <= pct x average, solved for new.
  const k = (1 + pct / 2) / (1 - pct / 2);
  const ends = [old / k, old * k];
  return {
    lo: Math.min(...ends, old - fixed),
    hi: Math.max(...ends, old + fixed),
  };
}

// excluded: both results are off the same end of the range, nothing to compare.
// undetermined: one result is out of range and the pair may or may not be within TEa.
export type PairOutcome = "pass" | "fail" | "excluded" | "undetermined";

export interface PairResult extends Difference {
  outcome: PairOutcome;
  oldSide: RangeSide | null;
  newSide: RangeSide | null;
}

/** Judges one old/new pair. An out-of-range value is replaced by the limit it
 *  crossed, so the figures are the smallest difference the pair can have. */
export function comparePair(
  oldVal: number,
  newVal: number,
  a: Analyte
): PairResult {
  const oldSide = rangeSide(oldVal, a);
  const newSide = rangeSide(newVal, a);
  const clamp = (v: number, side: RangeSide | null) =>
    side === "below" ? a.lowLimit! : side === "above" ? a.highLimit! : v;
  const d = differenceOf(clamp(oldVal, oldSide), clamp(newVal, newSide), a);
  const outcome: PairOutcome =
    oldSide && oldSide === newSide
      ? "excluded"
      : Math.abs(d.ratio) > 1
        ? "fail"
        : oldSide || newSide
          ? "undetermined"
          : "pass";
  return { ...d, outcome, oldSide, newSide };
}

// === Concentration levels ===

export const LEVELS = ["low", "mid", "high"] as const;
export type Level = (typeof LEVELS)[number];
/** Auto: ranked on the old-lot value. Otherwise set by the bench. */
export type LevelChoice = "auto" | Level;
export const LEVEL_NAME: Record<Level, string> = {
  low: "Low",
  mid: "Mid",
  high: "High",
};

export const isLevelChoice = (v: unknown): v is LevelChoice =>
  v === "auto" || (LEVELS as readonly unknown[]).includes(v);

/** One patient sample as typed. */
export interface PatientRow {
  old: string;
  new: string;
  level: LevelChoice;
}

export const emptyPatientRow = (): PatientRow => ({
  old: "",
  new: "",
  level: "auto",
});

export interface PatientResult extends PairResult {
  /** Null when left on Auto and there is nothing to compare. */
  level: Level | null;
}

export const isComparable = (r: PairResult) =>
  r.outcome === "pass" || r.outcome === "fail";

// Levels for a set of old-lot values, split into thirds by rank. Equal values
// share the middle rank of their group, and so a level.
function rankLevels(values: number[]): Level[] {
  const n = values.length;
  return values.map((v) => {
    const below = values.filter((x) => x < v).length;
    const equal = values.filter((x) => x === v).length;
    const rank = below + (equal - 1) / 2;
    if (n <= 2) return rank === (n - 1) / 2 ? "mid" : rank === 0 ? "low" : "high";
    return LEVELS[Math.floor((rank * 3) / n)];
  });
}

/** One result per row, by position; null where a row has no usable pair. */
export function evaluatePatients(
  rows: PatientRow[],
  a: Analyte
): (PatientResult | null)[] {
  const olds = rows.map((r) => parseNum(r.old));
  const results = rows.map((r, i): PatientResult | null => {
    const o = olds[i];
    const n = parseNum(r.new);
    if (o === null || n === null) return null;
    return {
      ...comparePair(o, n, a),
      level: r.level === "auto" ? null : r.level,
    };
  });
  const ranked = results.flatMap((r, i) => (r && isComparable(r) ? [i] : []));
  rankLevels(ranked.map((i) => olds[i]!)).forEach((level, k) => {
    results[ranked[k]]!.level ??= level;
  });
  return results;
}

export interface LevelResult {
  level: Level;
  /** Share of TEa used by each sample. */
  ratios: number[];
  /** Mean of the ratios; null when the level has no comparable samples. */
  meanRatio: number | null;
  /** Mean signed % difference, for display. */
  meanPct: number | null;
  /** The mean is over TEa. */
  over: boolean;
  /** Single samples over TEa. */
  samplesOver: number;
}

const average = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export function evaluateLevels(
  results: (PatientResult | null)[]
): LevelResult[] {
  return LEVELS.map((level) => {
    const at = results.filter(
      (r): r is PatientResult =>
        r != null && r.level === level && isComparable(r)
    );
    const ratios = at.map((r) => r.ratio);
    const meanRatio = at.length ? average(ratios) : null;
    return {
      level,
      ratios,
      meanRatio,
      meanPct: at.length ? average(at.map((r) => r.pctDiff)) : null,
      over:
        meanRatio != null &&
        Math.abs(meanRatio) > 1 + average(at.map((r) => r.slack)),
      samplesOver: at.filter((r) => r.outcome === "fail").length,
    };
  });
}

// === Lot verdict ===

/** Comparable patient samples needed before a lot can Pass. */
export const MIN_PATIENTS = 5;

export interface LotSummary {
  overall: "PASS" | "FAIL" | "REVIEW";
  reason:
    | "ok"
    | "level-over" // a level's mean is over TEa
    | "qc-rerun" // QC outside 2 SD, patients complete and within TEa
    | "qc" // QC outside 2 SD, patients or other QC not settled
    | "samples-over" // single samples over TEa, every level mean within
    | "range" // a result outside the reportable range is unsettled
    | "incomplete";
  levels: LevelResult[];
  comparable: number;
  samplesOver: number;
  undetermined: number;
  excludedBelow: number;
  excludedAbove: number;
  /** A QC level is missing or not fully entered. */
  qcOpen: boolean;
  /** A QC level has values outside the reportable range. */
  qcRange: boolean;
}

/** The lot verdict. Only patients can fail a lot, and only on a level's mean.
 *  unchecked = patient rows with a bad entry or one side missing. */
export function judgeLot(
  qc: QcResult[],
  patients: (PatientResult | null)[],
  unchecked: number
): LotSummary {
  const levels = evaluateLevels(patients);
  const comparable = levels.reduce((n, l) => n + l.ratios.length, 0);
  const samplesOver = levels.reduce((n, l) => n + l.samplesOver, 0);
  const count = (outcome: PairOutcome, side?: RangeSide) =>
    patients.filter(
      (r) => r?.outcome === outcome && (!side || r.oldSide === side)
    ).length;
  const undetermined = count("undetermined");
  const qcHas = (o: QcOutcome) =>
    qc.some((q) => q.status === "scored" && q.outcome === o);
  const qcOpen = qc.length === 0 || qc.some((q) => q.status !== "scored");
  const qcRange = qcHas("excluded") || qcHas("undetermined");
  const patientsDone = comparable >= MIN_PATIENTS && unchecked === 0;

  let overall: LotSummary["overall"] = "REVIEW";
  let reason: LotSummary["reason"];
  if (levels.some((l) => l.over)) {
    overall = "FAIL";
    reason = "level-over";
  } else if (qcHas("over-sd")) {
    reason =
      patientsDone &&
      samplesOver === 0 &&
      undetermined === 0 &&
      !qcOpen &&
      !qcRange
        ? "qc-rerun"
        : "qc";
  } else if (samplesOver > 0) reason = "samples-over";
  else if (qcRange || undetermined > 0) reason = "range";
  else if (qcOpen || !patientsDone) reason = "incomplete";
  else {
    overall = "PASS";
    reason = "ok";
  }
  return {
    overall,
    reason,
    levels,
    comparable,
    samplesOver,
    undetermined,
    excludedBelow: count("excluded", "below"),
    excludedAbove: count("excluded", "above"),
    qcOpen,
    qcRange,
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

// over-sd: needs further evaluation, never a failure by itself.
// excluded: every value is off the same end of the reportable range.
// undetermined: some values are out of range, so the mean is not a real average.
export type QcOutcome = "pass" | "over-sd" | "excluded" | "undetermined";

export interface QcScore {
  status: "scored";
  newMean: number;
  /** Relative to the 30-day mean. For display only. */
  pctDiff: number;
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
  // Exactly 2 SD is within.
  const limit = QC_SD_LIMIT * sd;
  const slack = SLACK * Math.max(Math.abs(mean), Math.abs(newMean), limit);
  const oldSide = rangeSide(mean, a);
  const sides = [oldSide, ...reps.map((v) => rangeSide(v, a))];
  const outOfRange = sides.some((s) => s !== null);
  let outcome: QcOutcome;
  if (outOfRange)
    outcome = sides.every((s) => s === oldSide) ? "excluded" : "undetermined";
  else outcome = absDiff > limit + slack ? "over-sd" : "pass";
  return {
    status: "scored",
    newMean,
    pctDiff:
      mean !== 0 ? Math.abs((newMean - mean) / mean) : newMean === 0 ? 0 : 1,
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
): { qcRows: QcRow[]; rows: PatientRow[] } {
  const qcRows = Array.from({ length: qcLevels }, emptyQcRow);
  const patients: PatientRow[] = [];
  for (const r of rows) {
    if (sampleKind(r.sample) === "Patient") {
      patients.push({ old: r.old, new: r.new, level: "auto" });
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
