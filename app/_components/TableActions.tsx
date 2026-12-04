interface TableActionsProps {
  onClear: () => void;
  onAddRow: () => void;
  count: number;
  rowCount: number;
}

export function TableActions({
  onClear,
  onAddRow,
  count,
  rowCount,
}: TableActionsProps) {
  return (
    <div className="table-actions">
      <div className="grp">
        <span>
          {count} of {rowCount} rows entered
        </span>
      </div>
      <div className="grp">
        <button className="link-btn" onClick={onAddRow}>
          Add rows
        </button>
        <button className="link-btn" onClick={onClear}>
          Clear rows
        </button>
        <button className="link-btn" onClick={() => window.print()}>
          Print / Export
        </button>
      </div>
    </div>
  );
}
