import type { Analyte, Row, Result } from "./types";
import { fmtPct, fmtNum, fmtRange } from "./utils";
import { SAMPLE_OPTIONS, rangeSide, type SampleLabel } from "../numeric";
import { parseNum, isInvalidEntry, allowedRange, parsePaste } from "../entry";

// Result label and cell style for an evaluated pair.
function verdictFor(res: Result): { label: string; cls: string } {
  switch (res.outcome) {
    case "pass":
      return { label: "Pass", cls: "pass" };
    case "fail":
      return { label: "Fail", cls: "fail" };
    case "undetermined":
      return { label: "Review", cls: "warn" };
    case "excluded":
      return {
        label: res.oldSide === "above" ? "Above range" : "Below range",
        cls: "excluded",
      };
  }
}

interface DataTableProps {
  rows: Row[];
  results: (Result | null)[];
  analyte: Analyte;
  updateRow: (
    i: number,
    field: "old" | "new" | "sample",
    val: string
  ) => void;
  onPaste: (start: number, col: "old" | "new", grid: string[][]) => void;
}

export function DataTable({
  rows,
  results,
  analyte,
  updateRow,
  onPaste,
}: DataTableProps) {
  const keyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    col: "old" | "new",
    i: number
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    document
      .querySelector<HTMLElement>(`[data-cell="${col}-${i + 1}"]`)
      ?.focus();
  };
  const paste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    col: "old" | "new",
    i: number
  ) => {
    const grid = parsePaste(e.clipboardData.getData("text"));
    if (grid) {
      e.preventDefault();
      onPaste(i, col, grid);
    }
  };
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 38 }}>#</th>
            <th>Sample</th>
            <th className="num">
              Old lot<span className="u">{analyte.units}</span>
            </th>
            <th className="num">
              New lot<span className="u">{analyte.units}</span>
            </th>
            <th className="num">Allowed new lot</th>
            <th className="num">% Diff</th>
            <th className="num">Abs Diff</th>
            <th className="center" style={{ width: 96 }}>
              Result
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const res = results[i] ?? null;
            const badOld = isInvalidEntry(r.old);
            const badNew = isInvalidEntry(r.new);
            const oldNum = parseNum(r.old);
            const range =
              oldNum != null ? allowedRange(oldNum, analyte) : null;
            const oldOut =
              oldNum != null && rangeSide(oldNum, analyte) != null;
            const verdict =
              badOld || badNew
                ? { label: "Check entry", cls: "warn" }
                : res
                  ? verdictFor(res)
                  : { label: "", cls: "" };
            // A difference from an out-of-range value is not a real number,
            // so it is shown only where it explains a Fail.
            const noDiff =
              res != null &&
              (res.oldSide != null || res.newSide != null) &&
              res.outcome !== "fail";
            const hasInput = r.old !== "" || r.new !== "";
            const pctOver =
              res != null &&
              !noDiff &&
              analyte.teaPct != null &&
              res.pctDiff > analyte.teaPct;
            const absOver =
              res != null &&
              !noDiff &&
              analyte.teaFixed != null &&
              res.absDiff > analyte.teaFixed;
            return (
              <tr
                key={i}
                className={
                  (hasInput ? "has-input" : "") +
                  (r.sample.startsWith("QC") ? " is-qc" : "")
                }
              >
                <td className="idx-cell">
                  {String(i + 1).padStart(2, "0")}
                </td>
                <td className="input-cell">
                  <select
                    className="cell-select"
                    value={r.sample}
                    aria-label={`Sample type row ${i + 1}`}
                    onChange={(e) =>
                      updateRow(i, "sample", e.target.value as SampleLabel)
                    }
                  >
                    {SAMPLE_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <span className="print-only print-val">{r.sample}</span>
                </td>
                <td className="input-cell">
                  <input
                    className={"cell-input" + (badOld ? " invalid" : "")}
                    value={r.old}
                    onChange={(e) => updateRow(i, "old", e.target.value)}
                    onKeyDown={(e) => keyDown(e, "old", i)}
                    onPaste={(e) => paste(e, "old", i)}
                    inputMode="decimal"
                    aria-label={`Old lot value row ${i + 1}`}
                    aria-invalid={badOld ? "true" : undefined}
                    data-cell={`old-${i}`}
                    {...(i === 0 ? { "data-first-cell": "" } : {})}
                    placeholder="—"
                  />
                  <span className="print-only print-val print-num">{r.old}</span>
                </td>
                <td className="input-cell">
                  <input
                    className={"cell-input" + (badNew ? " invalid" : "")}
                    value={r.new}
                    onChange={(e) => updateRow(i, "new", e.target.value)}
                    onKeyDown={(e) => keyDown(e, "new", i)}
                    onPaste={(e) => paste(e, "new", i)}
                    inputMode="decimal"
                    aria-label={`New lot value row ${i + 1}`}
                    aria-invalid={badNew ? "true" : undefined}
                    data-cell={`new-${i}`}
                    placeholder="—"
                  />
                  <span className="print-only print-val print-num">{r.new}</span>
                </td>
                <td className="diff-cell range">
                  {oldOut ? "—" : range ? fmtRange(range.lo, range.hi, r.old) : ""}
                </td>
                <td className={"diff-cell" + (pctOver ? " over" : "")}>
                  {res ? (noDiff ? "—" : fmtPct(res.pctDiff)) : ""}
                  {res && !noDiff && analyte.teaPct != null && (
                    <span className="compare">
                      / {fmtPct(analyte.teaPct, 0)}
                    </span>
                  )}
                </td>
                <td className={"diff-cell" + (absOver ? " over" : "")}>
                  {res ? (noDiff ? "—" : fmtNum(res.absDiff)) : ""}
                  {res && !noDiff && analyte.teaFixed != null && (
                    <span className="compare">/ {analyte.teaFixed}</span>
                  )}
                </td>
                <td className={"verdict-cell " + verdict.cls}>
                  {verdict.label}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
