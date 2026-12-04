import type { Analyte } from "./types";
import { SectionHeader } from "./SectionHeader";

export interface StudyInfo {
  oldLot: string;
  newLot: string;
  instrument: string;
  performedBy: string;
  date: string;
}

export const INSTRUMENTS = [
  "AU-A",
  "AU-B",
  "DxI-D",
  "DxI-E",
  "Alinity",
  "Variant",
  "Osmometer",
  "Manual bench",
  "Other",
] as const;

interface StudyDetailsProps {
  study: StudyInfo;
  onChange: (patch: Partial<StudyInfo>) => void;
}

export function StudyDetails({ study, onChange }: StudyDetailsProps) {
  return (
    <section className="study-section">
      <SectionHeader
        num="02"
        title="Study Details"
        helper={<>Optional on screen · printed on the record</>}
      />
      <div className="study-details" data-study="details">
        <div className="study-field">
          <label className="study-label" htmlFor="study-old-lot">
            Old lot no.
          </label>
          <input
            id="study-old-lot"
            className="study-input"
            data-study-field="oldLot"
            type="text"
            autoComplete="off"
            maxLength={64}
            value={study.oldLot}
            onChange={(e) => onChange({ oldLot: e.target.value })}
          />
        </div>
        <div className="study-field">
          <label className="study-label" htmlFor="study-new-lot">
            New lot no.
          </label>
          <input
            id="study-new-lot"
            className="study-input"
            data-study-field="newLot"
            type="text"
            autoComplete="off"
            maxLength={64}
            value={study.newLot}
            onChange={(e) => onChange({ newLot: e.target.value })}
          />
        </div>
        <div className="study-field">
          <label className="study-label" htmlFor="study-instrument">
            Instrument
          </label>
          <select
            id="study-instrument"
            className="study-input study-select"
            data-study-field="instrument"
            value={study.instrument}
            onChange={(e) => onChange({ instrument: e.target.value })}
          >
            <option value="">—</option>
            {INSTRUMENTS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </div>
        <div className="study-field">
          <label className="study-label" htmlFor="study-performed-by">
            Performed by
          </label>
          <input
            id="study-performed-by"
            className="study-input"
            data-study-field="performedBy"
            type="text"
            autoComplete="off"
            maxLength={64}
            placeholder="Initials"
            value={study.performedBy}
            onChange={(e) => onChange({ performedBy: e.target.value })}
          />
        </div>
        <div className="study-field">
          <label className="study-label" htmlFor="study-date">
            Date
          </label>
          <input
            id="study-date"
            className="study-input"
            data-study-field="date"
            type="date"
            value={study.date}
            onChange={(e) => onChange({ date: e.target.value })}
          />
        </div>
      </div>
      <p className="study-hint">
        Use sample numbers only. Do not enter patient names, MRNs or dates of
        birth.
      </p>
    </section>
  );
}

// Print-only one-line summary of the study. Blank fields print as a ruled
// blank so they can be filled in by hand.
export function PrintStudyLine({
  analyte,
  study,
}: {
  analyte: Analyte;
  study: StudyInfo;
}) {
  const items: [string, string, string][] = [
    ["analyte", "Analyte", analyte.name],
    ["specimen", "Specimen", analyte.specimen],
    ["platform", "Platform", analyte.instrument],
    ["oldLot", "Old lot", study.oldLot.trim()],
    ["newLot", "New lot", study.newLot.trim()],
    ["instrument", "Instrument", study.instrument],
    ["performedBy", "Performed by", study.performedBy.trim()],
    ["date", "Date", study.date],
  ];
  return (
    <div className="print-only print-study" data-print="study">
      <span className="ps-title">Study</span>
      {items.map(([key, label, value]) => (
        <span className="ps-item" key={key} data-print-field={key}>
          <span className="ps-label">{label}</span>{" "}
          {value ? (
            <span className="ps-value">{value}</span>
          ) : (
            <span className="ps-blank" aria-label={`${label} blank`}>
              &nbsp;
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
