import type { QualRow, QualCall } from "../qualitative";
import { SAMPLE_OPTIONS } from "../numeric";

interface QualTableProps {
  rows: QualRow[];
  updateRow: (i: number, patch: Partial<QualRow>) => void;
}

function CallOptions() {
  return (
    <>
      <option value="">—</option>
      <option value="POS">Positive / Reactive</option>
      <option value="NEG">Negative / Nonreactive</option>
    </>
  );
}

const CALL_LABEL: Record<QualCall, string> = {
  "": "—",
  POS: "Positive / Reactive",
  NEG: "Negative / Nonreactive",
};

export function QualTable({ rows, updateRow }: QualTableProps) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 38 }}>#</th>
            <th>Sample</th>
            <th>Old lot</th>
            <th>New lot</th>
            <th className="center" style={{ width: 96 }}>
              Result
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const both = r.old !== "" && r.new !== "";
            const agree = both && r.old === r.new;
            const n = i + 1;
            const sample = r.sample ?? (r.kind === "QC" ? "QC L1" : "Patient");
            return (
              <tr
                key={i}
                className={
                  (r.old !== "" || r.new !== "" ? "has-input" : "") +
                  (r.kind === "QC" ? " is-qc" : "")
                }
              >
                <td className="idx-cell">{String(n).padStart(2, "0")}</td>
                <td className="input-cell">
                  <select
                    className="cell-select"
                    value={sample}
                    aria-label={`Sample type row ${n}`}
                    onChange={(e) =>
                      updateRow(i, { sample: e.target.value })
                    }
                  >
                    {SAMPLE_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <span className="print-only print-val">{sample}</span>
                </td>
                <td className="input-cell">
                  <select
                    className="cell-select"
                    value={r.old}
                    aria-label={`Old lot result row ${n}`}
                    {...(i === 0 ? { "data-first-cell": "" } : {})}
                    onChange={(e) =>
                      updateRow(i, { old: e.target.value as QualCall })
                    }
                  >
                    <CallOptions />
                  </select>
                  <span className="print-only print-val">{CALL_LABEL[r.old]}</span>
                </td>
                <td className="input-cell">
                  <select
                    className="cell-select"
                    value={r.new}
                    aria-label={`New lot result row ${n}`}
                    onChange={(e) =>
                      updateRow(i, { new: e.target.value as QualCall })
                    }
                  >
                    <CallOptions />
                  </select>
                  <span className="print-only print-val">{CALL_LABEL[r.new]}</span>
                </td>
                <td
                  className={
                    "verdict-cell" +
                    (both ? (agree ? " pass" : " fail") : "")
                  }
                >
                  {both ? (agree ? "Agree" : "Disagree") : ""}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
