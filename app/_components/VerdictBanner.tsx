import type { Summary } from "./types";
import { fmtPct } from "./utils";

interface VerdictBannerProps {
  summary: Summary | null;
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
      : summary.overall === "PASS"
        ? "All paired values within TEa. Lot may be placed in service."
        : summary.overall === "FAIL"
          ? "Lot exceeds total allowable error. Do not place in service."
          : "Borderline — supervisor review required before release.";
  const subtitle =
    unchecked > 0
      ? (base ? base + " " : "") + uncheckedSentence(unchecked)
      : base;
  const total = summary?.total ?? 0;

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
          <div className="vm-label">Passing</div>
          <div className="vm-value">
            {summary?.passing ?? 0}
            <span className="frac">/{total}</span>
          </div>
        </div>
        <div>
          <div className="vm-label">Exceed TEa</div>
          <div className="vm-value">{summary?.failing ?? 0}</div>
        </div>
        <div>
          <div className="vm-label">Fail rate</div>
          <div className="vm-value">{summary ? fmtPct(summary.pctFail, 0) : "—"}</div>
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
