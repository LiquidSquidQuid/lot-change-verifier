import type { Analyte } from "../tea-data";
import type { SampleKind, SampleLabel } from "../numeric";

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
  pass: boolean;
  kind: SampleKind;
}

export type { Analyte };
