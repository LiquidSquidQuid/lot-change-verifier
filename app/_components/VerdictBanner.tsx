import type { NumericSummary } from "../numeric";
import { fmtPct } from "./utils";

interface VerdictBannerProps {
  summary: NumericSummary | null;
  showSig: boolean;
  demo?: boolean;
  /** Rows with an entry that is not a plain number. */
  unread?: number;
  /** Rows with only one of old/new filled. */
  incomplete?: number;
}

function uncheckedSentence(n: number): string {
  return `${n} ${n === 1 ? "row" : "rows"} could not be checked. Correct or clear ${n === 1 ? "it" : "them"} before release.`;
}

function baseSubtitle(s: NumericSummary): string {
  let text: string;
  if (s.reason === "ok") {
    text = "All QC and patient values within TEa. Lot may be placed in service.";
  } else if (s.reason === "qc") {
    const n = s.qcTotal - s.qcPass;
    text = `QC outside TEa at ${n} level${n === 1 ? "" : "s"}. Do not place in service.`;
  } else if (s.reason === "patients-over") {
    text =
      "More than 20% of patient samples exceed TEa. Do not place in service.";
  } else {
    const n = s.ptTotal - s.ptPass;
    text = `QC within TEa; ${n} patient sample${n === 1 ? "" : "s"} ${n === 1 ? "exceeds" : "exceed"} TEa. Supervisor review required before release.`;
  }
  if (s.qcTotal === 0) text += " No QC rows entered.";
  if (s.ptTotal === 0) text += " No patient rows entered.";
  return text;
}

export function VerdictBanner({
  summary,
  showSig,
  demo,
  unread = 0,
  incomplete = 0,
}: VerdictBannerProps) {
  const unchecked = unread + incomplete;
  // Rows that could not be checked never allow a clean Pass.
  const overall: "PASS" | "FAIL" | "REVIEW" =
    summary == null
      ? "REVIEW"
      : summary.overall === "PASS" && unchecked > 0
        ? "REVIEW"
        : summary.overall;
  const word =
    overall === "PASS" ? "Pass" : overall === "FAIL" ? "Fail" : "Review";
  const cls =
    overall === "PASS" ? "v-pass" : overall === "FAIL" ? "v-fail" : "v-review";
  const base =
    summary == null || (summary.overall === "PASS" && unchecked > 0)
      ? ""
      : baseSubtitle(summary);
  const subtitle =
    unchecked > 0
      ? (base ? base + " " : "") + uncheckedSentence(unchecked)
      : base;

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
        <span className="small">{subtitle}</span>
      </div>
      <div className="verdict-meta">
        <div>
          <div className="vm-label">QC</div>
          <div className="vm-value">
            {summary?.qcPass ?? 0}
            <span className="frac">/{summary?.qcTotal ?? 0}</span>
          </div>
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
          <div className="vm-value">{summary ? fmtPct(summary.worst) : "—"}</div>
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
