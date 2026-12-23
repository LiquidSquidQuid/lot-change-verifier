import { todayString } from "./utils";
import { TEA_VERSION } from "../tea-data";

export function Masthead() {
  return (
    <header className="masthead">
      <div className="seal" aria-hidden="true">
        L
      </div>
      <div className="wordmark">
        <div className="eyebrow">SAMC · Clinical Chemistry · QC</div>
        <h1>
          Lot Change <em>Verifier</em>
        </h1>
      </div>
      <div className="meta">
        <div className="meta-item">
          <span>Standard</span>
          <span className="keep-case">TEa v{TEA_VERSION}</span>
        </div>
        <div className="meta-item">
          <span>Regulation</span>
          <span>42 CFR 493</span>
        </div>
        <div className="meta-item">
          <span>Today</span>
          <span>{todayString()}</span>
        </div>
      </div>
    </header>
  );
}
