import type { Analyte } from "./types";
import { fmtOver, fmtPct, fmtSignedPct, keepTEa } from "./utils";
import { LimitScale } from "./QcScale";
import { LEVEL_NAME, type LevelResult } from "../numeric";

// Result label, an optional second line saying why, and the cell style.
function verdictOf(l: LevelResult): { label: string; why?: string; cls: string } {
  if (l.meanRatio == null) return { label: "—", cls: "none" };
  if (l.over) return { label: "Fail", why: "> TEa", cls: "fail" };
  if (l.samplesOver > 0)
    return { label: "Review", why: `${l.samplesOver} over TEa`, cls: "warn review" };
  return { label: "Pass", cls: "pass" };
}

// What TEa is on this analyte: "20%", "0.3", "20% or 0.2".
function teaText(a: Analyte): string {
  return [a.teaPct != null && fmtPct(a.teaPct, 0), a.teaFixed]
    .filter(Boolean)
    .join(" or ");
}

// Mean patient difference at each concentration level against TEa.
export function LevelTable({
  levels,
  analyte,
}: {
  levels: LevelResult[];
  analyte: Analyte;
}) {
  return (
    <div className="table-wrap level-wrap">
      <table className="table level-table">
        <thead>
          <tr>
            <th>Level</th>
            <th className="num">Samples</th>
            <th className="center">
              {keepTEa("±TEa")}
              <span className="u">{teaText(analyte)}</span>
            </th>
            <th className="num">Mean % diff</th>
            <th className="num">{keepTEa("TEa used")}</th>
            <th className="center">Result</th>
          </tr>
        </thead>
        <tbody>
          {levels.map((l) => {
            const verdict = verdictOf(l);
            const name = LEVEL_NAME[l.level];
            const used = l.meanRatio == null ? null : Math.abs(l.meanRatio);
            const usedText =
              used == null
                ? "—"
                : l.over
                  ? fmtOver(used, 1, (v) => fmtPct(v, 0), 100)
                  : fmtPct(used, 0);
            return (
              <tr key={l.level} className={used == null ? "is-empty" : ""}>
                <th scope="row">{name}</th>
                <td className="diff-cell">{l.ratios.length}</td>
                <td className="diff-cell scale-cell">
                  {used != null && (
                    <LimitScale
                      centre={0}
                      limit={1}
                      points={l.ratios.map((r) => ({
                        value: r,
                        over: Math.abs(r) > 1,
                      }))}
                      mean={l.meanRatio}
                      cls={verdict.cls}
                      label={`${name} level mean uses ${usedText} of TEa`}
                    />
                  )}
                </td>
                <td className={"diff-cell mean-cell " + verdict.cls}>
                  {l.meanPct == null ? "—" : fmtSignedPct(l.meanPct)}
                </td>
                <td className="diff-cell">{usedText}</td>
                <td className={"verdict-cell " + verdict.cls}>
                  {verdict.label}
                  {verdict.why && (
                    <span className="why">{keepTEa(verdict.why)}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
