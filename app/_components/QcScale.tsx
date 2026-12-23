import type { CSSProperties } from "react";
import { QC_SD_LIMIT } from "../numeric";
import { fmtQcMean } from "./utils";

interface QcScaleProps {
  mean: number;
  sd: number;
  /** Decimals for the end labels. */
  precision: number;
  /** New-mean range TEa allows; drawn as a secondary mark. */
  tea: { lo: number; hi: number } | null;
  reps: string[];
  newMean: number | null;
  /** Result style: pass, warn or excluded. */
  cls: string;
}

// Where the new lot sits around the 30-day mean. The shaded band is the QC
// limit (2 SD) and sets the scale, which stretches a little when that brings
// the TEa marks into view.
export function QcScale({
  mean,
  sd,
  precision,
  tea,
  reps,
  newMean,
  cls,
}: QcScaleProps) {
  const limit = QC_SD_LIMIT * sd;
  const teaHalf = tea ? (tea.hi - mean) * 1.15 : 0;
  const half =
    teaHalf <= limit * 2.5 ? Math.max(limit * 1.4, teaHalf) : limit * 1.4;
  // Position in percent, held to the edges; off = which edge it ran past.
  const at = (v: number) => {
    const x = 50 + ((v - mean) / half) * 50;
    return {
      off: x < 0 ? " off-lo" : x > 100 ? " off-hi" : "",
      style: { left: `${Math.min(100, Math.max(0, x))}%` } as CSSProperties,
    };
  };
  // A concentration cannot go below zero, so neither does its band.
  const floor = (v: number) => (mean >= 0 ? Math.max(0, v) : v);
  const lo = floor(mean - limit);
  const hi = mean + limit;
  const d = Math.min(4, precision);
  const newAt = newMean != null ? at(newMean) : null;
  const label =
    (newMean != null ? `New mean ${fmtQcMean(newMean, reps)}, ` : "") +
    `${QC_SD_LIMIT} SD range ${lo.toFixed(d)} to ${hi.toFixed(d)}`;
  return (
    <div className={"qc-scale " + cls} role="img" aria-label={label}>
      <div
        className="band"
        style={{ left: at(lo).style.left, right: `${50 - (limit / half) * 50}%` }}
      />
      <div className="axis" />
      {[-1, 1].map((k) => (
        <i key={k} className="sd-tick" style={at(mean + k * sd).style} />
      ))}
      <i className="centre" />
      {tea &&
        tea.hi > mean &&
        [floor(tea.lo), tea.hi].map((v, i) =>
          at(v).off ? null : <i key={i} className="tea" style={at(v).style} />
        )}
      {reps.map((r, i) => {
        if (r.trim() === "") return null;
        const { off, style } = at(Number(r));
        return <i key={i} className={"rep" + off} style={style} />;
      })}
      {newAt && <i className={"new-mean" + newAt.off} style={newAt.style} />}
      <span className="end" style={at(lo).style}>
        {lo.toFixed(d)}
      </span>
      <span className="end" style={at(hi).style}>
        {hi.toFixed(d)}
      </span>
    </div>
  );
}
