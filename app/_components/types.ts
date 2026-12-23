import type { Analyte } from "../tea-data";
import type { PairOutcome, RangeSide } from "../numeric";

/** One patient sample as typed. */
export interface Row {
  old: string;
  new: string;
}

export interface Result {
  idx: number;
  old: number;
  new: number;
  pctDiff: number;
  absDiff: number;
  outcome: PairOutcome;
  oldSide: RangeSide | null;
  newSide: RangeSide | null;
}

export type { Analyte };
