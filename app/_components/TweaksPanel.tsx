"use client";

import { useState } from "react";

interface TweaksPanelProps {
  theme: string;
  density: string;
  showSig: boolean;
  onThemeChange: (t: string) => void;
  onDensityChange: (d: string) => void;
  onShowSigChange: (v: boolean) => void;
  onDemo: () => void;
  canDemo: boolean;
}

export function TweaksPanel({
  theme,
  density,
  showSig,
  onThemeChange,
  onDensityChange,
  onShowSigChange,
  onDemo,
  canDemo,
}: TweaksPanelProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        className="tweaks-toggle"
        onClick={() => setIsOpen(!isOpen)}
        title="Settings"
        aria-label="Toggle settings panel"
      >
        ⚙
      </button>
      {isOpen && (
        <div className="tweaks-panel">
          <div className="tp-title">Settings</div>

          <div className="tp-group">
            <div className="tp-label">Palette</div>
            <div className="tp-options">
              {["paper", "graphite", "ink"].map((t) => (
                <button
                  key={t}
                  className={"tp-opt" + (theme === t ? " is-active" : "")}
                  onClick={() => onThemeChange(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="tp-group">
            <div className="tp-label">Density</div>
            <div className="tp-options">
              {["compact", "comfortable", "roomy"].map((d) => (
                <button
                  key={d}
                  className={"tp-opt" + (density === d ? " is-active" : "")}
                  onClick={() => onDensityChange(d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="tp-group">
            <div className="tp-label">Signature line</div>
            <div
              className="tp-toggle"
              onClick={() => onShowSigChange(!showSig)}
            >
              <div
                className={
                  "tp-toggle-track" + (showSig ? " is-on" : "")
                }
              >
                <div className="tp-toggle-thumb" />
              </div>
              <span
                style={{
                  fontFamily: "var(--mono)",
                  fontSize: "11px",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase" as const,
                  color: "var(--ink-3)",
                }}
              >
                {showSig ? "On" : "Off"}
              </span>
            </div>
          </div>

          <div className="tp-group">
            <div className="tp-label">Training</div>
            <div className="tp-options">
              <button
                className="tp-opt"
                onClick={onDemo}
                disabled={!canDemo}
              >
                Fill demo data
              </button>
            </div>
            {!canDemo && (
              <div
                style={{
                  fontFamily: "var(--mono)",
                  fontSize: "11px",
                  color: "var(--ink-2)",
                  marginTop: 6,
                }}
              >
                Pick an analyte first
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
