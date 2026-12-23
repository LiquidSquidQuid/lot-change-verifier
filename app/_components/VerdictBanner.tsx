import {
  QC_SD_LIMIT,
  type NumericSummary,
  type QcOutcome,
  type QcResult,
} from "../numeric";
import { fmtPct, keepTEa } from "./utils";

interface VerdictBannerProps {
  summary: NumericSummary | null;
  /** One result per QC level of the analyte. */
  qc: QcResult[];
  showSig: boolean;
  demo?: boolean;
  /** Patient rows with a bad entry or only one of old/new filled. */
  unchecked: number;
}

// Compact state of one QC level. The mark carries the meaning without colour;
// the name spells it out for screen readers and on hover.
function chipFor(res: QcResult): { mark: string; name: string; cls: string } {
  switch (res.status) {
    case "empty":
      return { mark: "—", name: "not entered", cls: "todo" };
    case "invalid":
      return { mark: "!", name: "check entry", cls: "todo" };
    case "incomplete":
      return {
        mean: { mark: "no mean", name: "30-day mean missing", cls: "todo" },
        sd: { mark: "no SD", name: "30-day SD missing", cls: "todo" },
        reps: {
          mark: `${res.reps}/3`,
          name: `${res.reps} of 3 replicates`,
          cls: "todo",
        },
      }[res.needs];
    case "scored":
      switch (res.outcome) {
        case "pass":
          return { mark: "✓", name: "pass", cls: "pass" };
        case "over-sd":
          return {
            mark: `> ${QC_SD_LIMIT} SD`,
            name: `mean outside ${QC_SD_LIMIT} SD`,
            cls: "review",
          };
        case "over-tea":
          return { mark: "> TEa", name: "mean over TEa", cls: "review" };
        case "undetermined":
          return { mark: "range?", name: "out-of-range result", cls: "review" };
        case "excluded":
          return res.oldSide === "above"
            ? { mark: "> range", name: "above range", cls: "review" }
            : { mark: "< range", name: "below range", cls: "review" };
      }
  }
}

const count = (n: number, one: string, many = one + "s") =>
  `${n} ${n === 1 ? one : many}`;

// "level 2", "levels 1 and 2" for the QC levels with the given outcome.
function levelsWith(qc: QcResult[], outcome: QcOutcome): string | null {
  const n = qc.flatMap((q, i) =>
    q.status === "scored" && q.outcome === outcome ? [i + 1] : []
  );
  if (n.length === 0) return null;
  if (n.length === 1) return `level ${n[0]}`;
  return `levels ${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

function qcReason(qc: QcResult[]): string {
  const sd = levelsWith(qc, "over-sd");
  const tea = levelsWith(qc, "over-tea");
  return (
    "QC mean " +
    [sd && `outside ${QC_SD_LIMIT} SD at ${sd}`, tea && `over TEa at ${tea}`]
      .filter(Boolean)
      .join(", ")
  );
}

const patientsOver = (s: NumericSummary) =>
  `${count(s.ptTotal - s.ptPass, "patient sample exceeds", "patient samples exceed")} TEa`;

// Why the lot is not a Pass, or null when the scored results are all clean.
function mainReason(s: NumericSummary, qc: QcResult[]): string | null {
  switch (s.reason) {
    case "ok":
      return null;
    case "qc":
      return qcReason(qc);
    case "patients-over":
      return `Over 20% of ${s.ptExcluded + s.ptUndetermined > 0 ? "comparable " : ""}patient samples exceed TEa`;
    case "patients-some":
      return patientsOver(s);
    case "none-comparable":
      return "No comparable results";
    case "no-comparable-patients":
      return "No comparable patient results";
    case "range":
      return s.qcExcluded + s.qcUndetermined > 0
        ? "QC outside reportable range"
        : "Patient result outside reportable range";
  }
}

export function VerdictBanner({
  summary,
  qc,
  showSig,
  demo,
  unchecked,
}: VerdictBannerProps) {
  const qcOpen = qc.some((q) => q.status !== "scored");
  // An unfinished QC level or patient row never allows a clean Pass.
  const overall: "PASS" | "FAIL" | "REVIEW" =
    summary == null || (summary.overall === "PASS" && (qcOpen || unchecked > 0))
      ? "REVIEW"
      : summary.overall;
  const word =
    overall === "PASS" ? "Pass" : overall === "FAIL" ? "Fail" : "Review";
  const cls =
    overall === "PASS" ? "v-pass" : overall === "FAIL" ? "v-fail" : "v-review";

  const uncheckedText = unchecked
    ? `${count(unchecked, "patient row")} unchecked`
    : "";
  const reason = summary && mainReason(summary, qc);
  let subtitle: string;
  if (overall === "FAIL") {
    subtitle = `${reason}. Do not place in service.`;
  } else if (overall === "REVIEW") {
    const qcRange =
      summary && summary.qcExcluded + summary.qcUndetermined > 0
        ? "QC outside reportable range"
        : null;
    const why = [
      ...new Set([
        qcOpen ? "QC incomplete" : qcRange,
        reason ?? uncheckedText,
      ]),
    ].filter(Boolean);
    let action = reason
      ? "Supervisor review required."
      : "Complete before release.";
    if (summary?.reason === "qc") {
      // A QC shift that the patients do not share goes to the lead tech.
      // Anything less settled goes back to the bench first.
      if (
        !qcOpen &&
        unchecked === 0 &&
        summary.ptUndetermined === 0 &&
        summary.ptTotal > 0 &&
        summary.ptPass === summary.ptTotal
      ) {
        why.push("patients within TEa");
        action = "Lead tech review required.";
      } else {
        if (summary.ptPass < summary.ptTotal) why.push(patientsOver(summary));
        action = "Rerun QC; do not place in service yet.";
      }
    }
    subtitle = `${why.join("; ")}. ${action}`;
  } else {
    const patients =
      summary!.ptTotal + summary!.ptExcluded > 0
        ? "patients within TEa"
        : "no patient samples";
    subtitle = `QC within ${QC_SD_LIMIT} SD; ${patients}. Lot may be placed in service.`;
  }

  // Patient pairs left out of the counts; QC levels say so on their chips.
  const notes: string[] = [];
  if (summary && summary.ptExcluded > 0) {
    const below =
      summary.excludedBelow -
      qc.filter(
        (q) =>
          q.status === "scored" &&
          q.outcome === "excluded" &&
          q.oldSide === "below"
      ).length;
    const above = summary.ptExcluded - below;
    if (below > 0)
      notes.push(`${count(below, "patient pair")} excluded: below range`);
    if (above > 0)
      notes.push(`${count(above, "patient pair")} excluded: above range`);
  }
  if (summary && summary.ptUndetermined > 0)
    notes.push(
      `${count(summary.ptUndetermined, "patient pair needs", "patient pairs need")} review: out of range`
    );
  if (reason && uncheckedText) notes.push(uncheckedText);

  return (
    <div
      className={"verdict-banner " + cls}
      data-unchecked={unchecked}
      role="status"
      aria-live="polite"
    >
      {demo && (
        <div className="demo-band">Demo data · not QC or patient results</div>
      )}
      <div className="verdict-stamp">
        {word}.
        <span className="small">{keepTEa(subtitle)}</span>
        {notes.length > 0 && (
          <span className="small note">{notes.join(" · ")}</span>
        )}
      </div>
      <div className="verdict-meta">
        <div>
          <div className="vm-label">QC</div>
          <ul className="qc-chips">
            {qc.map((q, i) => {
              const chip = chipFor(q);
              return (
                <li
                  key={i}
                  className={"qc-chip " + chip.cls}
                  title={`QC level ${i + 1}: ${chip.name}`}
                >
                  <span aria-hidden="true">
                    L{i + 1} <b>{chip.mark}</b>
                  </span>
                  <span className="sr-only">
                    QC level {i + 1}: {chip.name}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <div className="vm-label">Patients</div>
          <div className="vm-value">
            {summary?.ptPass ?? 0}
            <span className="frac">/{summary?.ptTotal ?? 0}</span>
          </div>
        </div>
        <div>
          <div className="vm-label">Patient fail rate</div>
          <div className="vm-value">
            {summary && summary.ptTotal > 0
              ? fmtPct(summary.ptFailRate, 0)
              : "—"}
          </div>
        </div>
        <div>
          <div className="vm-label">Worst drift</div>
          <div className="vm-value">
            {summary && summary.qcTotal + summary.ptTotal > 0
              ? fmtPct(summary.worst)
              : "—"}
          </div>
        </div>
      </div>
      {showSig && (
        <div className="verdict-sig">
          <div className="sig">&nbsp;</div>
          <div className="sig-label">Approved by</div>
        </div>
      )}
    </div>
  );
}
