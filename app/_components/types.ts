import type { Analyte } from "../tea-data";
import type {
  PairOutcome,
  RangeSide,
  SampleKind,
  SampleLabel,
} from "../numeric";

export interface Row {
  sample: SampleLabel;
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
  kind: SampleKind;
}

export type { Analyte };
