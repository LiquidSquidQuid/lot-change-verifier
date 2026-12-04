import { TOTAL_ANALYTES, QUANTITATIVE_ANALYTES } from "../tea-data";

export function EmptyState() {
  return (
    <div className="empty-state">
      <div className="es-mark">¶</div>
      <div className="es-title">Awaiting analyte selection</div>
      <div className="es-hint">
        Choose an analyte above to begin verification
      </div>
      <div className="es-hint">
        {TOTAL_ANALYTES - QUANTITATIVE_ANALYTES.length} qualitative assays are verified by category agreement on the form and are not listed here
      </div>
    </div>
  );
}
