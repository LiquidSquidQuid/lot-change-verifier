import type { CSSProperties } from "react";
import { QC_SD_LIMIT } from "../numeric";
import { fmtQcMean } from "./utils";

interface LimitScaleProps {
  /** Middle of the band and its half-width, in the units of the points. */
  centre: number;
  limit: number;
  /** Lower edge of the band, when it is cut short. */
  bandLo?: number;
  ticks?: number[];
  points: { value: number; over?: boolean }[];
  mean: number | null;
  /** Labels under the two band edges. */
  ends?: [string, string];
  /** Result style: pass, warn, fail or excluded. */
  cls: string;
  label: string;
}

// Points and their mean against a limit. The shaded band is the limit and sets
// the scale; anything further out is an arrow held at the edge.
export function LimitScale({
  centre,
  limit,
  bandLo = centre - limit,
  ticks = [],
  points,
  mean,
  ends,
  cls,
  label,
}: LimitScaleProps) {
  const half = limit * 1.4;
  const at = (v: number) => {
    const x = 50 + ((v - centre) / half) * 50;
    return {
      off: x < 0 ? " off-lo" : x > 100 ? " off-hi" : "",
      style: { left: `${Math.min(100, Math.max(0, x))}%` } as CSSProperties,
    };
  };
  const hi = centre + limit;
  const meanAt = mean != null ? at(mean) : null;
  return (
    <div className={"limit-scale " + cls} role="img" aria-label={label}>
      <div
        className="band"
        style={{ left: at(bandLo).style.left, right: `${50 - 50 / 1.4}%` }}
      />
      <div className="axis" />
      {ticks.map((t) => (
        <i key={t} className="tick" style={at(t).style} />
      ))}
      <i className="centre" />
      {points.map((p, i) => {
        const { off, style } = at(p.value);
        return (
          <i
            key={i}
            className={"point" + (p.over ? " over" : "") + off}
            style={style}
          />
        );
      })}
      {meanAt && <i className={"mean" + meanAt.off} style={meanAt.style} />}
      {ends?.map((text, i) => (
        <span key={i} className="end" style={at(i ? hi : bandLo).style}>
          {text}
        </span>
      ))}
    </div>
  );
}

interface QcScaleProps {
  mean: number;
  sd: number;
  /** Decimals for the end labels. */
  precision: number;
  reps: string[];
  newMean: number | null;
  cls: string;
}

// Where the new lot sits around the 30-day mean, against 2 SD.
export function QcScale({
  mean,
  sd,
  precision,
  reps,
  newMean,
  cls,
}: QcScaleProps) {
  const limit = QC_SD_LIMIT * sd;
  // A concentration cannot go below zero, so neither does its band.
  const lo = mean >= 0 ? Math.max(0, mean - limit) : mean - limit;
  const d = Math.min(4, precision);
  const ends: [string, string] = [lo.toFixed(d), (mean + limit).toFixed(d)];
  return (
    <LimitScale
      centre={mean}
      limit={limit}
      bandLo={lo}
      ticks={[mean - sd, mean + sd]}
      points={reps
        .filter((r) => r.trim() !== "")
        .map((r) => ({ value: Number(r) }))}
      mean={newMean}
      ends={ends}
      cls={cls}
      label={
        (newMean != null ? `New mean ${fmtQcMean(newMean, reps)}, ` : "") +
        `${QC_SD_LIMIT} SD range ${ends[0]} to ${ends[1]}`
      }
    />
  );
}
