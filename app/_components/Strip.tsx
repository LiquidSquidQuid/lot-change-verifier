import { TEA_VERSION, TOTAL_ANALYTES, QUANTITATIVE_ANALYTES } from "../tea-data";
import { keepTEa } from "./utils";

interface StripProps {
  onClear: () => void;
  hasData: boolean;
}

export function Strip({ onClear, hasData }: StripProps) {
  return (
    <div className="strip">
      <div>
        {keepTEa("Total Allowable Error (TEa) limits")} v{TEA_VERSION} · {TOTAL_ANALYTES} analytes · {QUANTITATIVE_ANALYTES.length} numeric · {TOTAL_ANALYTES - QUANTITATIVE_ANALYTES.length} qualitative
      </div>
      <div className="strip-actions">
        <a className="strip-link" href="/AMR_Chart.xlsx" download>
          AMR chart (Excel)
        </a>
        <button className="btn-clear" onClick={onClear} disabled={!hasData}>
          Clear Session
        </button>
      </div>
    </div>
  );
}
