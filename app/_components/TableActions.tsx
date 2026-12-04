import { MAX_ROWS } from "../entry";

interface TableActionsProps {
  onClear: () => void;
  onAddRow: () => void;
  count: number;
  rowCount: number;
  onPrint: () => void;
  atMax: boolean;
}

export function TableActions({
  onClear,
  onAddRow,
  count,
  rowCount,
  onPrint,
  atMax,
}: TableActionsProps) {
  return (
    <div className="table-actions">
      <div className="grp">
        <span>
          {count} of {rowCount} rows entered
        </span>
      </div>
      <div className="grp">
        <button className="link-btn" onClick={onAddRow} disabled={atMax}>
          {atMax ? `Maximum ${MAX_ROWS} rows` : "Add rows"}
        </button>
        <button className="link-btn" onClick={onClear}>
          Clear rows
        </button>
        <button className="link-btn" onClick={onPrint}>
          Print / Export
        </button>
      </div>
    </div>
  );
}
