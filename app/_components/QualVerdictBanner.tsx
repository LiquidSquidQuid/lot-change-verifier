import type { QualSummary } from "../qualitative";

interface QualVerdictBannerProps {
  summary: QualSummary;
  showSig: boolean;
  demo?: boolean;
}

export function QualVerdictBanner({
  summary,
  showSig,
  demo,
}: QualVerdictBannerProps) {
  const word =
    summary.overall === "PASS"
      ? "Pass"
      : summary.overall === "FAIL"
        ? "Fail"
        : "Review";
  const cls =
    summary.overall === "PASS"
      ? "v-pass"
      : summary.overall === "FAIL"
        ? "v-fail"
        : "v-review";
  let subtitle: string;
  let note = "";
  if (summary.overall === "FAIL") {
    subtitle = `${summary.disagree} ${summary.disagree === 1 ? "sample disagrees" : "samples disagree"}. Do not place in service.`;
  } else if (summary.overall === "REVIEW") {
    subtitle =
      summary.missingSide === "both" || summary.missingSide === null
        ? "No completed samples."
        : `No known ${summary.missingSide} sample. Run one before release.`;
  } else {
    subtitle = "All samples agree. Lot may be placed in service.";
    if (summary.qcOnlySide)
      note = `${summary.qcOnlySide} side covered by QC only`;
  }

  return (
    <div
      className={"verdict-banner " + cls}
      role="status"
      aria-live="polite"
    >
      {demo && (
        <div className="demo-band">Demo data · not QC or patient results</div>
      )}
      <div className="verdict-stamp">
        {word}.
        <span className="small">{subtitle}</span>
        {note && <span className="small note">{note}</span>}
      </div>
      <div className="verdict-meta">
        <div>
          <div className="vm-label">Agree</div>
          <div className="vm-value">
            {summary.agree}
            <span className="frac">/{summary.total}</span>
          </div>
        </div>
        <div>
          <div className="vm-label">Disagree</div>
          <div className="vm-value">{summary.disagree}</div>
        </div>
        <div>
          <div className="vm-label">Pos / Neg</div>
          <div className="vm-value">
            {summary.positives} / {summary.negatives}
          </div>
        </div>
        <div>
          <div className="vm-label">QC / Patients</div>
          <div className="vm-value">
            {summary.total - summary.patients} / {summary.patients}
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
