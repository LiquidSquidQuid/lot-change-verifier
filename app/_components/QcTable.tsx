import type { Analyte } from "./types";
import { fmtPct, fmtQcMean, fmtSdDiff, keepTEa } from "./utils";
import { QcScale } from "./QcScale";
import { allowedRange, isInvalidEntry, parseNum, parsePaste } from "../entry";
import {
  QC_FIELDS,
  QC_SD_LIMIT,
  decimals,
  rangeSide,
  type QcField,
  type QcResult,
  type QcRow,
} from "../numeric";

const FIELD_LABEL: Record<QcField, string> = {
  mean: "30-day mean",
  sd: "30-day SD",
  rep1: "replicate 1",
  rep2: "replicate 2",
  rep3: "replicate 3",
};

// Result label, an optional second line saying why, and the cell style.
function verdictOf(res: QcResult): { label: string; why?: string; cls: string } {
  switch (res.status) {
    case "empty":
      return { label: "", cls: "" };
    case "invalid":
      return { label: "Check entry", cls: "warn" };
    case "incomplete":
      return {
        label: { mean: "Need mean", sd: "Need SD", reps: "Need 3 reps" }[
          res.needs
        ],
        cls: "warn",
      };
    case "scored":
      switch (res.outcome) {
        case "pass":
          return { label: "Pass", cls: "pass" };
        case "over-sd":
          return { label: "Review", why: `> ${QC_SD_LIMIT} SD`, cls: "warn review" };
        case "over-tea":
          return { label: "Review", why: "> TEa", cls: "warn review" };
        case "undetermined":
          return { label: "Review", why: "Range", cls: "warn review" };
        case "excluded":
          return {
            label: res.oldSide === "above" ? "Above range" : "Below range",
            cls: "excluded",
          };
      }
  }
}

interface QcTableProps {
  rows: QcRow[];
  results: QcResult[];
  analyte: Analyte;
  updateRow: (i: number, field: QcField, val: string) => void;
  onPaste: (start: number, field: QcField, grid: string[][]) => void;
}

export function QcTable({
  rows,
  results,
  analyte,
  updateRow,
  onPaste,
}: QcTableProps) {
  // Enter moves down the column, then to the top of the next one, and from the
  // last replicate on to the patient table.
  const keyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    field: QcField,
    i: number
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const nextField = QC_FIELDS[QC_FIELDS.indexOf(field) + 1];
    const target =
      i + 1 < rows.length
        ? `qc-${field}-${i + 1}`
        : nextField
          ? `qc-${nextField}-0`
          : "old-0";
    document.querySelector<HTMLElement>(`[data-cell="${target}"]`)?.focus();
  };
  const paste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    field: QcField,
    i: number
  ) => {
    const grid = parsePaste(e.clipboardData.getData("text"));
    if (grid) {
      e.preventDefault();
      onPaste(i, field, grid);
    }
  };
  return (
    <div className="table-wrap qc-wrap">
      <table className="table qc-table">
        <colgroup>
          <col style={{ width: "4.5%" }} />
          <col style={{ width: "8.5%" }} />
          <col style={{ width: "7.5%" }} />
          <col style={{ width: "7.5%" }} span={3} />
          <col style={{ width: "9%" }} />
          <col style={{ width: "19.5%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "7.5%" }} />
          <col style={{ width: "11%" }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} aria-label="Level" />
            <th colSpan={2} scope="colgroup" className="center group">
              Old lot<span className="u">{analyte.units}</span>
            </th>
            <th colSpan={4} scope="colgroup" className="center group">
              New lot<span className="u">{analyte.units}</span>
            </th>
            <th rowSpan={2} className="center">
              ±{QC_SD_LIMIT} SD
              <span className="u tea-key">{keepTEa("TEa")}</span>
            </th>
            <th rowSpan={2} className="num">
              Diff in SD
            </th>
            <th rowSpan={2} className="num">
              % Diff
            </th>
            <th rowSpan={2} className="center">
              Result
            </th>
          </tr>
          <tr>
            <th className="num">30-day mean</th>
            <th className="num">30-day SD</th>
            <th className="num">Rep 1</th>
            <th className="num">Rep 2</th>
            <th className="num">Rep 3</th>
            <th className="num inner-last">New mean</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const res: QcResult = results[i] ?? { status: "empty" };
            const scored = res.status === "scored" ? res : null;
            const verdict = verdictOf(res);
            const reps = [r.rep1, r.rep2, r.rep3];
            const mean = parseNum(r.mean);
            const sd = parseNum(r.sd);
            const inScale =
              mean != null &&
              sd != null &&
              sd > 0 &&
              rangeSide(mean, analyte) == null;
            // Same rule as the patient table: a difference from an
            // out-of-range value is shown only where it explains the result.
            const noDiff =
              scored != null &&
              scored.outOfRange &&
              scored.outcome !== "over-tea";
            const pctOver =
              scored != null &&
              !noDiff &&
              analyte.teaPct != null &&
              scored.pctDiff > analyte.teaPct;
            const hasInput = QC_FIELDS.some((f) => r[f] !== "");
            return (
              <tr key={i} className={(hasInput ? "has-input" : "") + " is-qc"}>
                <td className="idx-cell">L{i + 1}</td>
                {QC_FIELDS.map((f) => {
                  const bad =
                    isInvalidEntry(r[f]) ||
                    (f === "sd" && (parseNum(r.sd) ?? 1) <= 0);
                  return (
                    <td className="input-cell" key={f}>
                      <input
                        className={"cell-input" + (bad ? " invalid" : "")}
                        value={r[f]}
                        onChange={(e) => updateRow(i, f, e.target.value)}
                        onKeyDown={(e) => keyDown(e, f, i)}
                        onPaste={(e) => paste(e, f, i)}
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`QC level ${i + 1} ${FIELD_LABEL[f]}`}
                        aria-invalid={bad ? "true" : undefined}
                        data-cell={`qc-${f}-${i}`}
                        {...(i === 0 && f === "mean"
                          ? { "data-first-cell": "" }
                          : {})}
                        placeholder="—"
                      />
                      <span className="print-only print-val print-num">
                        {r[f]}
                      </span>
                    </td>
                  );
                })}
                <td className="diff-cell new-mean-cell">
                  {scored && fmtQcMean(scored.newMean, reps)}
                </td>
                <td className="diff-cell scale-cell">
                  {inScale && (
                    <QcScale
                      mean={mean}
                      sd={sd}
                      precision={Math.max(decimals(r.mean), decimals(r.sd))}
                      tea={allowedRange(mean, analyte)}
                      reps={reps.map((v) => (parseNum(v) == null ? "" : v))}
                      newMean={scored ? scored.newMean : null}
                      cls={verdict.cls}
                    />
                  )}
                </td>
                <td
                  className={"diff-cell sd-cell " + (noDiff ? "" : verdict.cls)}
                >
                  {scored &&
                    (noDiff ? (
                      "—"
                    ) : (
                      <>
                        {fmtSdDiff(scored.sdDiff)}
                        <span className="unit">SD</span>
                      </>
                    ))}
                </td>
                <td className={"diff-cell" + (pctOver ? " over" : "")}>
                  {scored && (noDiff ? "—" : fmtPct(scored.pctDiff))}
                </td>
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
