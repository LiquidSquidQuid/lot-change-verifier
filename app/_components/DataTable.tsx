import type { Analyte } from "./types";
import { fmtPct, fmtNum, fmtOver, fmtRange } from "./utils";
import {
  LEVELS,
  LEVEL_NAME,
  allowedRange,
  rangeSide,
  type LevelChoice,
  type PatientResult,
  type PatientRow,
} from "../numeric";
import { parseNum, isInvalidEntry, parsePaste } from "../entry";

// Result label and cell style for an evaluated pair.
function verdictFor(res: PatientResult): { label: string; cls: string } {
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

// Above this many entered rows the printed table uses tighter lines, so that 20
// still fit on one page.
const DENSE_ROWS = 12;

interface DataTableProps {
  rows: PatientRow[];
  results: (PatientResult | null)[];
  analyte: Analyte;
  updateRow: (i: number, patch: Partial<PatientRow>) => void;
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
  const entered = rows.filter((r) => r.old !== "" || r.new !== "").length;
  return (
    <div className="table-wrap">
      <table className={"table" + (entered > DENSE_ROWS ? " dense" : "")}>
        <thead>
          <tr>
            <th style={{ width: 38 }}>#</th>
            <th className="level-col">Level</th>
            <th className="num">
              Old lot<span className="u">{analyte.units}</span>
            </th>
            <th className="num">
              New lot<span className="u">{analyte.units}</span>
            </th>
            <th className="num">Allowed new lot</th>
            <th className="num">
              % Diff<span className="u">of avg</span>
            </th>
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
            // so it is shown only where it explains a Fail, as the least it
            // can be.
            const outOfRange =
              res != null && (res.oldSide != null || res.newSide != null);
            const failed = res?.outcome === "fail";
            const noDiff = outOfRange && !failed;
            const least = outOfRange && failed ? "≥ " : "";
            const hasInput = r.old !== "" || r.new !== "";
            const { teaPct, teaFixed } = analyte;
            const pct = Math.abs(res?.pctDiff ?? 0);
            const abs = Math.abs(res?.diff ?? 0);
            const pctOver = failed && teaPct != null;
            const absOver = failed && teaFixed != null;
            const autoLevel = r.level === "auto" ? res?.level : null;
            return (
              <tr key={i} className={hasInput ? "has-input" : ""}>
                <td className="idx-cell">
                  {String(i + 1).padStart(2, "0")}
                </td>
                <td className="input-cell level-cell">
                  {/* Reachable by Tab once the row is filled, so it does not
                      interrupt typing down the table. */}
                  <select
                    className={
                      "cell-select" + (r.level === "auto" ? " is-auto" : "")
                    }
                    value={r.level}
                    aria-label={`Level row ${i + 1}`}
                    tabIndex={res ? undefined : -1}
                    data-cell={`level-${i}`}
                    onChange={(e) =>
                      updateRow(i, { level: e.target.value as LevelChoice })
                    }
                  >
                    <option value="auto">
                      {autoLevel ? `Auto · ${LEVEL_NAME[autoLevel]}` : "Auto"}
                    </option>
                    {LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {LEVEL_NAME[l]}
                      </option>
                    ))}
                  </select>
                  <span className="print-only print-val">
                    {r.level !== "auto"
                      ? `${LEVEL_NAME[r.level]} (set)`
                      : autoLevel
                        ? LEVEL_NAME[autoLevel]
                        : "—"}
                  </span>
                </td>
                <td className="input-cell">
                  <input
                    className={"cell-input" + (badOld ? " invalid" : "")}
                    value={r.old}
                    onChange={(e) => updateRow(i, { old: e.target.value })}
                    onKeyDown={(e) => keyDown(e, "old", i)}
                    onPaste={(e) => paste(e, "old", i)}
                    inputMode="decimal"
                    aria-label={`Old lot value row ${i + 1}`}
                    aria-invalid={badOld ? "true" : undefined}
                    data-cell={`old-${i}`}
                    placeholder="—"
                  />
                  <span className="print-only print-val print-num">{r.old}</span>
                </td>
                <td className="input-cell">
                  <input
                    className={"cell-input" + (badNew ? " invalid" : "")}
                    value={r.new}
                    onChange={(e) => updateRow(i, { new: e.target.value })}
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
                  {oldOut
                    ? "—"
                    : range
                      ? fmtRange(range.lo, range.hi, r.old, r.new)
                      : ""}
                </td>
                <td className={"diff-cell" + (pctOver ? " over" : "")}>
                  {res &&
                    (noDiff
                      ? "—"
                      : least +
                        (pctOver ? fmtOver(pct, teaPct, fmtPct, 100) : fmtPct(pct)))}
                  {res && !noDiff && teaPct != null && (
                    <span className="compare">
                      / {fmtPct(teaPct, 0)}
                    </span>
                  )}
                </td>
                <td className={"diff-cell" + (absOver ? " over" : "")}>
                  {res &&
                    (noDiff
                      ? "—"
                      : least +
                        (absOver ? fmtOver(abs, teaFixed, fmtNum) : fmtNum(abs)))}
                  {res && !noDiff && teaFixed != null && (
                    <span className="compare">/ {teaFixed}</span>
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
