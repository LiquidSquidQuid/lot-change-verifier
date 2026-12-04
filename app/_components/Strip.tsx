import { TEA_VERSION, QUANTITATIVE_ANALYTES } from "../tea-data";

interface StripProps {
  onClear: () => void;
  hasData: boolean;
}

export function Strip({ onClear, hasData }: StripProps) {
  return (
    <div className="strip">
      <div>
        <span className="dot" />
        System Online · TEa Reference Database v{TEA_VERSION} Loaded · {QUANTITATIVE_ANALYTES.length} Quantitative Analytes
      </div>
      <button className="btn-clear" onClick={onClear} disabled={!hasData}>
        Clear Session
      </button>
    </div>
  );
}
