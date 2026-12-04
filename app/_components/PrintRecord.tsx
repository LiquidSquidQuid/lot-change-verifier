import { TEA_VERSION } from "../tea-data";

// Print-only pieces of the record. Hidden on screen via .print-only.

export function PrintDemoBand() {
  return (
    <div className="print-only print-demo-band" data-print="demo-band">
      DEMO DATA — NOT A RECORD
    </div>
  );
}

export function PrintSignature() {
  return (
    <div className="print-only print-sig" data-print="signature">
      <div className="ps-sig">
        <div className="ps-sig-line">&nbsp;</div>
        <div className="ps-sig-label">Performed by / date</div>
      </div>
      <div className="ps-sig">
        <div className="ps-sig-line">&nbsp;</div>
        <div className="ps-sig-label">Reviewed by / date</div>
      </div>
    </div>
  );
}

export function PrintFooter({ printedAt }: { printedAt: string | null }) {
  return (
    <div className="print-only print-footer" data-print="footer">
      TEa Reference Database v{TEA_VERSION} · printed {printedAt ?? "—"} ·
      lot-change-verifier
    </div>
  );
}
