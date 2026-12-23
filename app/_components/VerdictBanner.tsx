import {
  LEVEL_NAME,
  MIN_PATIENTS,
  QC_SD_LIMIT,
  type LevelResult,
  type LotSummary,
  type QcResult,
} from "../numeric";
import { keepTEa } from "./utils";

interface VerdictBannerProps {
  summary: LotSummary;
  /** One result per QC level of the analyte. */
  qc: QcResult[];
  showSig: boolean;
  demo?: boolean;
  /** Patient rows with a bad entry or only one of old/new filled. */
  unchecked: number;
}

interface Chip {
  mark: string;
  name: string;
  cls: string;
}

const count = (n: number, one: string, many = one + "s") =>
  `${n} ${n === 1 ? one : many}`;

// "2", "1 and 2", "1, 2 and 3".
const list = (v: (string | number)[]) =>
  v.length < 2 ? v.join() : `${v.slice(0, -1).join(", ")} and ${v[v.length - 1]}`;

// Compact state of one QC level. The mark carries the meaning without colour;
// the name spells it out for screen readers and on hover.
function qcChip(res: QcResult): Chip {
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
        case "undetermined":
          return { mark: "range?", name: "out-of-range result", cls: "review" };
        case "excluded":
          return res.oldSide === "above"
            ? { mark: "> range", name: "above range", cls: "review" }
            : { mark: "< range", name: "below range", cls: "review" };
      }
  }
}

function levelChip(l: LevelResult): Chip {
  if (l.meanRatio == null) return { mark: "—", name: "no samples", cls: "none" };
  if (l.over) return { mark: "> TEa", name: "mean over TEa", cls: "fail" };
  if (l.samplesOver > 0)
    return {
      mark: `${l.samplesOver} over`,
      name: `mean within TEa, ${count(l.samplesOver, "sample")} over`,
      cls: "review",
    };
  return { mark: "✓", name: "mean within TEa", cls: "pass" };
}

function Chips({ of, items }: { of: string; items: [string, Chip][] }) {
  return (
    <ul className="qc-chips">
      {items.map(([label, chip]) => (
        <li
          key={label}
          className={"qc-chip " + chip.cls}
          title={`${of} ${label}: ${chip.name}`}
        >
          <span aria-hidden="true">
            {label} <b>{chip.mark}</b>
          </span>
          <span className="sr-only">
            {of} {label}: {chip.name}
          </span>
        </li>
      ))}
    </ul>
  );
}

// One sentence on why, one on what to do.
function verdictText(
  s: LotSummary,
  qc: QcResult[],
  unchecked: number
): string {
  if (s.reason === "ok")
    return `QC within ${QC_SD_LIMIT} SD; patients within TEa. Lot may be placed in service.`;
  if (s.reason === "level-over") {
    const over = s.levels.filter((l) => l.over).map((l) => LEVEL_NAME[l.level]);
    return `Mean difference over TEa at ${list(over)} level${over.length > 1 ? "s" : ""}. Do not place in service.`;
  }
  const patients =
    s.samplesOver > 0
      ? `${count(s.samplesOver, "patient sample")} over TEa`
      : s.undetermined > 0
        ? "patient result outside reportable range"
        : s.comparable < MIN_PATIENTS
          ? `${s.comparable}/${MIN_PATIENTS} patient samples`
          : unchecked > 0
            ? `${count(unchecked, "patient row")} unchecked`
            : null;
  const qcState = s.qcRange
    ? "QC outside reportable range"
    : s.qcOpen
      ? "QC incomplete"
      : null;
  const say = (...why: (string | null)[]) => {
    const text = why.filter(Boolean).join("; ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  if (s.reason === "qc" || s.reason === "qc-rerun") {
    const at = qc.flatMap((q, i) =>
      q.status === "scored" && q.outcome === "over-sd" ? [i + 1] : []
    );
    const out = `QC outside ${QC_SD_LIMIT} SD at level${at.length > 1 ? "s" : ""} ${list(at)}`;
    return s.reason === "qc-rerun"
      ? `${out}; patients within TEa. Acceptable once QC is rerun; notify lead tech.`
      : `${say(out, qcState, patients)}. Rerun QC; do not place in service yet.`;
  }
  const action = {
    "samples-over": "Do not place in service until resolved.",
    range: "Supervisor review required.",
    incomplete: "Complete before release.",
  }[s.reason];
  return `${say(qcState, patients)}. ${action}`;
}

export function VerdictBanner({
  summary,
  qc,
  showSig,
  demo,
  unchecked,
}: VerdictBannerProps) {
  const { overall, comparable } = summary;
  const word =
    overall === "PASS" ? "Pass" : overall === "FAIL" ? "Fail" : "Review";
  const cls =
    overall === "PASS" ? "v-pass" : overall === "FAIL" ? "v-fail" : "v-review";
  const subtitle = verdictText(summary, qc, unchecked);

  // Patient pairs left out of the level means, and rows not judged at all.
  const notes: string[] = [];
  const { excludedBelow, excludedAbove, undetermined } = summary;
  if (excludedBelow > 0)
    notes.push(`${count(excludedBelow, "patient pair")} excluded: below range`);
  if (excludedAbove > 0)
    notes.push(`${count(excludedAbove, "patient pair")} excluded: above range`);
  if (undetermined > 0)
    notes.push(
      `${count(undetermined, "patient pair needs", "patient pairs need")} review: out of range`
    );
  if (unchecked > 0 && !subtitle.includes("unchecked"))
    notes.push(`${count(unchecked, "patient row")} unchecked`);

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
      <div className="verdict-meta lot-meta">
        <div>
          <div className="vm-label">QC</div>
          <Chips
            of="QC level"
            items={qc.map((q, i) => [`L${i + 1}`, qcChip(q)])}
          />
        </div>
        <div>
          <div className="vm-label">Patient levels</div>
          <Chips
            of="Patient level"
            items={summary.levels.map((l) => [
              LEVEL_NAME[l.level],
              levelChip(l),
            ])}
          />
        </div>
        <div>
          <div className="vm-label">Samples</div>
          <div className="vm-value">
            {comparable}
            <span className="frac">
              {comparable < MIN_PATIENTS ? "/" : "min "}
              {MIN_PATIENTS}
            </span>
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
