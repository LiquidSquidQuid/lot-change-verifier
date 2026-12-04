import { TEA_VERSION, TOTAL_ANALYTES, QUANTITATIVE_ANALYTES } from "../tea-data";

interface StripProps {
  onClear: () => void;
  hasData: boolean;
}

export function Strip({ onClear, hasData }: StripProps) {
  return (
    <div className="strip">
      <div>
        <span className="dot" />
        System Online · TEa Reference Database v{TEA_VERSION} Loaded · {TOTAL_ANALYTES} Analytes · {QUANTITATIVE_ANALYTES.length} Quantitative · {TOTAL_ANALYTES - QUANTITATIVE_ANALYTES.length} Qualitative
      </div>
      <button className="btn-clear" onClick={onClear} disabled={!hasData}>
        Clear Session
      </button>
    </div>
  );
}
