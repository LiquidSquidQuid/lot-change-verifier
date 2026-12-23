import type { Analyte } from "./types";
import { SectionHeader } from "./SectionHeader";
import { keepTEa } from "./utils";
import { TEA_VERSION } from "../tea-data";
import { QC_SD_LIMIT } from "../numeric";

interface AnalyteCardProps {
  analyte: Analyte;
}

function reportableRange(a: Analyte): string | null {
  const { lowLimit: lo, highLimit: hi, units } = a;
  if (lo != null && hi != null) return `${lo} – ${hi} ${units}`;
  if (lo != null) return `≥ ${lo} ${units}`;
  if (hi != null) return `≤ ${hi} ${units}`;
  return null;
}

export function AnalyteCard({ analyte }: AnalyteCardProps) {
  const teaPct = analyte.teaPct;
  const teaFixed = analyte.teaFixed;

  const tolerance =
    teaPct != null && teaFixed != null ? (
      <>
        ±{(teaPct * 100).toFixed(1)}
        <span className="unit">%</span> <em>or</em> ±{teaFixed}
        <span className="unit">{analyte.fixedUnits}</span>
      </>
    ) : teaPct != null ? (
      <>
        ±{(teaPct * 100).toFixed(1)}
        <span className="unit">%</span>
      </>
    ) : teaFixed != null ? (
      <>
        ±{teaFixed}
        <span className="unit">{analyte.fixedUnits}</span>
      </>
    ) : (
      <>—</>
    );

  const isQual = analyte.criterion === "Qualitative";
  const range = reportableRange(analyte);

  return (
    <>
      <SectionHeader
        num="03"
        title="Acceptance Criteria"
        helper={keepTEa(`Total Allowable Error (TEa) v${TEA_VERSION}`)}
      />
      <div className="analyte-card has-basis">
        <div className="cell">
          <div className="cell-label">Analyte</div>
          <div className="cell-value">
            {analyte.name}
            <span className="sub">
              {analyte.specimen} · {analyte.instrument}
            </span>
          </div>
        </div>
        <div className="cell">
          <div className="cell-label">
            {isQual ? "Acceptance" : "Total Allowable Error"}
          </div>
          <div className="cell-value">
            {isQual ? (
              <>
                Agreement
                <span className="sub">Every pair must match</span>
              </>
            ) : (
              tolerance
            )}
          </div>
        </div>
        <div className="cell">
          <div className="cell-label">Decision Rule</div>
          <div className="cell-value">
            {isQual ? "Qualitative" : analyte.criterion.split(" ")[0]}
            <span className="sub">
              {isQual
                ? "At least 1 positive and 1 negative"
                : analyte.criterion}
            </span>
            {!isQual && <span className="sub">QC: ±{QC_SD_LIMIT} SD</span>}
          </div>
        </div>
        <div className="cell">
          <div className="cell-label">QC Levels</div>
          <div className="cell-value">
            {analyte.qcLevels}
            <span className="sub">
              {isQual
                ? "Result: positive / negative"
                : `Reporting units: ${analyte.units}`}
            </span>
          </div>
        </div>
      </div>
      <div className={"analyte-basis" + (analyte.provisional ? " is-provisional" : "")}>
        <div className="basis-item">
          <div className="basis-label">
            {keepTEa("Total Allowable Error (TEa) basis")}
          </div>
          <div className="basis-text">
            {analyte.source || "Not yet documented"}
          </div>
          {analyte.provisional && (
            <div className="basis-flag">
              Provisional limit · pending Laboratory Medical Director
              ratification
            </div>
          )}
        </div>
        {!isQual && (
          <div className="basis-item">
            <div className="basis-label">Reportable range</div>
            <div className="basis-text">
              {range ? (
                <>
                  <strong>{range}</strong> · {analyte.limitSource}
                </>
              ) : (
                "Not documented · out-of-range results are not screened"
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
