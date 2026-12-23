"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { flushSync } from "react-dom";
import { TEA_DATA, type Analyte } from "./tea-data";
import { Masthead } from "./_components/Masthead";
import { Strip } from "./_components/Strip";
import { Picker } from "./_components/Picker";
import { AnalyteCard } from "./_components/AnalyteCard";
import { SectionHeader } from "./_components/SectionHeader";
import { QcTable } from "./_components/QcTable";
import { DataTable } from "./_components/DataTable";
import { TableActions } from "./_components/TableActions";
import { VerdictBanner } from "./_components/VerdictBanner";
import { QualTable } from "./_components/QualTable";
import { QualVerdictBanner } from "./_components/QualVerdictBanner";
import { EmptyState } from "./_components/EmptyState";
import { Colophon } from "./_components/Colophon";
import { TweaksPanel } from "./_components/TweaksPanel";
import {
  StudyDetails,
  PrintStudyLine,
  INSTRUMENTS,
  type StudyInfo,
} from "./_components/StudyDetails";
import {
  PrintDemoBand,
  PrintSignature,
  PrintFooter,
} from "./_components/PrintRecord";
import { demoQcFor, demoValuesFor, todayISO } from "./_components/utils";
import { parseNum, isInvalidEntry, MAX_ROWS } from "./entry";
import type { Row, Result } from "./_components/types";
import {
  emptyQualRows,
  summarizeQualitative,
  type QualRow,
} from "./qualitative";
import {
  QC_FIELDS,
  SAMPLE_OPTIONS,
  defaultSample,
  emptyQcRow,
  evaluateQc,
  judgePair,
  migratePairedRows,
  rangeSide,
  sampleKind,
  summarizeNumeric,
  type NumericOutcome,
  type QcField,
  type QcRow,
  type SampleLabel,
} from "./numeric";

const ROW_COUNT = 10;
const EMPTY_ROWS = (): Row[] =>
  Array.from({ length: ROW_COUNT }, () => ({ old: "", new: "" }));
const EMPTY_QC_ROWS = (qcLevels: number): QcRow[] =>
  Array.from({ length: qcLevels }, emptyQcRow);
const EMPTY_QUAL_ROWS = (qcLevels: number): QualRow[] =>
  emptyQualRows().map((r, i) => {
    const sample = defaultSample(i, qcLevels);
    return { ...r, sample, kind: sampleKind(sample) };
  });
const isSample = (v: unknown): v is SampleLabel =>
  (SAMPLE_OPTIONS as readonly unknown[]).includes(v);

const emptyStudy = (): StudyInfo => ({
  oldLot: "",
  newLot: "",
  instrument: "",
  performedBy: "",
  date: todayISO(),
});

// === Session persistence ===
const SESSION_KEY = "lcv-session";

interface SavedSession {
  analyte: Analyte;
  qcRows: QcRow[];
  rows: Row[];
  qualRows: QualRow[];
  study: StudyInfo;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";

// Returns null for anything missing, stale or malformed. Version 1 sessions,
// which kept QC in the paired rows, are converted.
function parseSession(raw: string | null): SavedSession | null {
  if (!raw) return null;
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(d) || (d.v !== 1 && d.v !== 2) || !isStr(d.analyte)) return null;
  const analyte = TEA_DATA.find((a) => a.name === d.analyte);
  if (!analyte) return null;

  const rawRows = d.rows;
  if (
    !Array.isArray(rawRows) ||
    rawRows.length < 1 ||
    rawRows.length > MAX_ROWS ||
    !rawRows.every((r) => isObj(r) && isStr(r.old) && isStr(r.new))
  )
    return null;
  let rows: Row[];
  let qcRows: QcRow[];
  if (d.v === 1) {
    ({ rows, qcRows } = migratePairedRows(
      rawRows.map((r, i) => ({
        sample: isSample(r.sample)
          ? r.sample
          : defaultSample(i, analyte.qcLevels),
        old: r.old,
        new: r.new,
      })),
      analyte.qcLevels
    ));
    while (rows.length < ROW_COUNT) rows.push({ old: "", new: "" });
  } else {
    const rawQc = d.qcRows;
    if (
      !Array.isArray(rawQc) ||
      !rawQc.every((r) => isObj(r) && QC_FIELDS.every((f) => isStr(r[f])))
    )
      return null;
    rows = rawRows.map((r) => ({ old: r.old, new: r.new }));
    // Always one row per level the analyte has now.
    qcRows = EMPTY_QC_ROWS(analyte.qcLevels).map((blank, i) => {
      const r = rawQc[i];
      return r
        ? { mean: r.mean, sd: r.sd, rep1: r.rep1, rep2: r.rep2, rep3: r.rep3 }
        : blank;
    });
  }

  const calls = ["", "POS", "NEG"];
  const rawQual = d.qualRows;
  if (
    !Array.isArray(rawQual) ||
    rawQual.length < 1 ||
    rawQual.length > MAX_ROWS ||
    !rawQual.every(
      (r) =>
        isObj(r) &&
        (r.kind === "Patient" || r.kind === "QC") &&
        isStr(r.old) &&
        calls.includes(r.old) &&
        isStr(r.new) &&
        calls.includes(r.new)
    )
  )
    return null;
  const qualRows = rawQual.map((r) => {
    const sample: SampleLabel = isSample(r.sample)
      ? r.sample
      : r.kind === "QC"
        ? "QC L1"
        : "Patient";
    return {
      kind: sampleKind(sample),
      sample,
      old: r.old,
      new: r.new,
    };
  }) as QualRow[];

  const st = d.study;
  if (
    !isObj(st) ||
    !isStr(st.oldLot) ||
    !isStr(st.newLot) ||
    !isStr(st.instrument) ||
    !isStr(st.performedBy) ||
    !isStr(st.date)
  )
    return null;
  const study: StudyInfo = {
    oldLot: st.oldLot,
    newLot: st.newLot,
    instrument: (INSTRUMENTS as readonly string[]).includes(st.instrument)
      ? st.instrument
      : "",
    performedBy: st.performedBy,
    date: /^\d{4}-\d{2}-\d{2}$/.test(st.date) ? st.date : todayISO(),
  };
  return { analyte, qcRows, rows, qualRows, study };
}

export default function Page() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Analyte | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [qcRows, setQcRows] = useState<QcRow[]>([]);
  const [rows, setRows] = useState<Row[]>(EMPTY_ROWS);
  const [qualRows, setQualRows] = useState<QualRow[]>(() => EMPTY_QUAL_ROWS(0));
  const [isDemo, setIsDemo] = useState(false);
  const [study, setStudy] = useState<StudyInfo>(emptyStudy);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [printedAt, setPrintedAt] = useState<string | null>(null);
  // Set when a saved session is restored so the analyte-change focus effect
  // does not move focus into the table on page load.
  const skipFocusRef = useRef(false);

  // Tweaks
  const [theme, setTheme] = useState("paper");
  const [density, setDensity] = useState("comfortable");
  const [showSig, setShowSig] = useState(true);

  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load persisted tweaks
  useEffect(() => {
    try {
      const stored = localStorage.getItem("lcv-tweaks");
      if (stored) {
        const parsed = JSON.parse(stored);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load of saved display settings after hydration
        if (parsed.theme) setTheme(parsed.theme);
        if (parsed.density) setDensity(parsed.density);
        if (parsed.showSig !== undefined) setShowSig(parsed.showSig);
      }
    } catch {
      // ignore
    }
  }, []);

  // Restore the saved session once after hydration
  useEffect(() => {
    try {
      const saved = parseSession(localStorage.getItem(SESSION_KEY));
      if (saved) {
        skipFocusRef.current = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of the saved session after hydration
        setSelected(saved.analyte);
        setSearch(saved.analyte.name);
        setQcRows(saved.qcRows);
        setRows(saved.rows);
        setQualRows(saved.qualRows);
        setStudy(saved.study);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore (storage unavailable)
    }
    setSessionLoaded(true);
  }, []);

  // Persist the session (not while demo data is showing)
  useEffect(() => {
    if (!sessionLoaded || isDemo) return;
    try {
      if (!selected) {
        localStorage.removeItem(SESSION_KEY);
      } else {
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            v: 2,
            analyte: selected.name,
            qcRows,
            rows,
            qualRows,
            study,
          })
        );
      }
    } catch {
      // ignore (storage full or unavailable)
    }
  }, [sessionLoaded, isDemo, selected, qcRows, rows, qualRows, study]);

  // Stamp the print time just before printing (Ctrl/Cmd+P or the button)
  const stampPrintTime = useCallback(() => {
    flushSync(() =>
      setPrintedAt(
        new Date().toLocaleString("en-US", {
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
      )
    );
  }, []);
  useEffect(() => {
    window.addEventListener("beforeprint", stampPrintTime);
    return () => window.removeEventListener("beforeprint", stampPrintTime);
  }, [stampPrintTime]);
  const onPrint = () => {
    stampPrintTime();
    window.print();
  };

  // Persist tweaks
  useEffect(() => {
    localStorage.setItem(
      "lcv-tweaks",
      JSON.stringify({ theme, density, showSig })
    );
  }, [theme, density, showSig]);

  // Apply theme/density to body
  useEffect(() => {
    document.body.classList.remove(
      "theme-paper",
      "theme-graphite",
      "theme-ink"
    );
    document.body.classList.add(`theme-${theme}`);
    document.body.classList.remove(
      "density-compact",
      "density-comfortable",
      "density-roomy"
    );
    document.body.classList.add(`density-${density}`);
  }, [theme, density]);

  // Derived: filtered analytes
  const filtered = useMemo(() => {
    if (!search) return TEA_DATA;
    const s = search.toLowerCase();
    return TEA_DATA.filter(
      (a) =>
        a.name.toLowerCase().includes(s) ||
        a.instrument.toLowerCase().includes(s) ||
        a.specimen.toLowerCase().includes(s)
    );
  }, [search]);

  // Derived: grouped by instrument
  const grouped = useMemo(() => {
    const map = new Map<string, Analyte[]>();
    filtered.forEach((a) => {
      const k = a.instrument;
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(a);
    });
    return Array.from(map.entries());
  }, [filtered]);

  // Derived: flat list for keyboard nav
  const flat = useMemo(
    () => grouped.flatMap(([, items]) => items),
    [grouped]
  );

  // Derived: one result per QC level
  const qcResults = useMemo(
    () => (selected ? qcRows.map((r) => evaluateQc(r, selected)) : []),
    [qcRows, selected]
  );

  // Derived: patient results (preserves null for positional indexing)
  const results = useMemo((): (Result | null)[] => {
    if (!selected) return [];
    return rows.map((r, i) => {
      const o = parseNum(r.old);
      const n = parseNum(r.new);
      if (o === null || n === null) return null;
      const pctDiff =
        o !== 0 ? Math.abs((n - o) / o) : n === 0 ? 0 : 1;
      const absDiff = Math.abs(n - o);
      return {
        idx: i,
        old: o,
        new: n,
        pctDiff,
        absDiff,
        outcome: judgePair(o, n, selected),
        oldSide: rangeSide(o, selected),
        newSide: rangeSide(n, selected),
      };
    });
  }, [rows, selected]);

  const isQual = selected?.criterion === "Qualitative";

  const qualSummary = useMemo(
    () => (isQual ? summarizeQualitative(qualRows) : null),
    [isQual, qualRows]
  );

  // Patient rows that cannot be evaluated: a non-numeric entry, or only one
  // side filled
  const unchecked = useMemo(
    () =>
      rows.filter(
        (r) =>
          isInvalidEntry(r.old) ||
          isInvalidEntry(r.new) ||
          (r.old.trim() === "") !== (r.new.trim() === "")
      ).length,
    [rows]
  );

  // Derived: summary with worst drift
  const summary = useMemo(() => {
    const outcomes: NumericOutcome[] = [];
    for (const q of qcResults)
      if (q.status === "scored") outcomes.push({ kind: "QC", ...q });
    for (const r of results) if (r) outcomes.push({ kind: "Patient", ...r });
    return summarizeNumeric(outcomes);
  }, [qcResults, results]);

  const anyNumericEntry =
    summary != null ||
    unchecked > 0 ||
    qcResults.some((q) => q.status !== "empty");

  // Actions
  const selectAnalyte = useCallback(
    (a: Analyte) => {
      if (a.name !== selected?.name) {
        setQcRows(EMPTY_QC_ROWS(a.qcLevels));
        setRows(EMPTY_ROWS());
        setQualRows(EMPTY_QUAL_ROWS(a.qcLevels));
        setIsDemo(false);
      }
      setSelected(a);
      setSearch(a.name);
      setOpen(false);
      setActiveIdx(0);
    },
    [selected]
  );

  const selectedName = selected?.name;
  // Focus the first entry control once an analyte is chosen
  useEffect(() => {
    if (!selectedName) return;
    if (skipFocusRef.current) {
      skipFocusRef.current = false;
      return;
    }
    document.querySelector<HTMLElement>("[data-first-cell]")?.focus();
  }, [selectedName]);

  const clearAll = () => {
    setSelected(null);
    setSearch("");
    setQcRows([]);
    setRows(EMPTY_ROWS());
    setQualRows(EMPTY_QUAL_ROWS(0));
    setIsDemo(false);
    setActiveIdx(0);
    setStudy(emptyStudy());
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    inputRef.current?.focus();
  };

  const updateStudy = (patch: Partial<StudyInfo>) =>
    setStudy((prev) => ({ ...prev, ...patch }));

  const qcLevels = selected?.qcLevels ?? 0;

  const updateQcRow = (i: number, field: QcField, val: string) => {
    setIsDemo(false);
    setQcRows((prev) =>
      prev.map((r, k) => (k === i ? { ...r, [field]: val } : r))
    );
  };

  // Fills across and down from the focused cell; anything past the last level
  // or column has nowhere to go and is dropped.
  const pasteQc = (start: number, field: QcField, grid: string[][]) => {
    setIsDemo(false);
    const col = QC_FIELDS.indexOf(field);
    setQcRows((prev) =>
      prev.map((r, k) => {
        const next = { ...r };
        grid[k - start]?.forEach((cell, c) => {
          const f = QC_FIELDS[col + c];
          if (f) next[f] = cell;
        });
        return next;
      })
    );
  };

  const updateRow = (i: number, field: "old" | "new", val: string) => {
    setIsDemo(false);
    setRows((prev) => {
      const copy = [...prev];
      copy[i] = { ...copy[i], [field]: val };
      return copy;
    });
  };

  const updateQualRow = (i: number, patch: Partial<QualRow>) => {
    setIsDemo(false);
    setQualRows((prev) => {
      const copy = [...prev];
      const next = { ...copy[i], ...patch };
      if (patch.sample !== undefined) next.kind = sampleKind(patch.sample);
      copy[i] = next;
      return copy;
    });
  };

  const onDemo = () => {
    if (isQual) {
      const demo = [...qualRows];
      while (demo.length < 4) {
        const sample = defaultSample(demo.length, qcLevels);
        demo.push({ kind: sampleKind(sample), sample, old: "", new: "" });
      }
      const calls = ["NEG", "POS", "NEG", "POS"] as const;
      calls.forEach((c, i) => {
        demo[i] = { ...demo[i], old: c, new: c };
      });
      setQualRows(demo);
      setIsDemo(true);
      return;
    }
    if (selected) {
      setQcRows(demoQcFor(selected));
      setRows(demoValuesFor(selected));
      setIsDemo(true);
    }
  };

  const onClearRows = () => {
    setIsDemo(false);
    if (isQual) setQualRows(EMPTY_QUAL_ROWS(qcLevels));
    else {
      setQcRows(EMPTY_QC_ROWS(qcLevels));
      setRows(EMPTY_ROWS());
    }
  };

  const addRow = () => {
    setIsDemo(false);
    if (isQual) {
      setQualRows((prev) => {
        const extra = Math.max(0, Math.min(2, MAX_ROWS - prev.length));
        return [
          ...prev,
          ...Array.from({ length: extra }, (_, k) => {
            const sample = defaultSample(prev.length + k, qcLevels);
            return {
              kind: sampleKind(sample),
              sample,
              old: "" as const,
              new: "" as const,
            };
          }),
        ];
      });
    } else {
      setRows((prev) => {
        const extra = Math.max(0, Math.min(5, MAX_ROWS - prev.length));
        return [
          ...prev,
          ...Array.from({ length: extra }, () => ({ old: "", new: "" })),
        ];
      });
    }
  };

  const pasteRows = (
    startRow: number,
    col: "old" | "new",
    grid: string[][]
  ) => {
    setIsDemo(false);
    setRows((prev) => {
      const copy = [...prev];
      grid.forEach((cells, i) => {
        const t = startRow + i;
        if (t >= MAX_ROWS) return;
        while (copy.length <= t) copy.push({ old: "", new: "" });
        if (cells.length >= 2) {
          copy[t] = { old: cells[0], new: cells[1] };
        } else {
          copy[t] = { ...copy[t], [col]: cells[0] };
        }
      });
      return copy;
    });
  };

  // Keyboard nav for picker
  const onKey = useCallback(
    (e: React.KeyboardEvent) => {
      if (!open) {
        if (e.key === "ArrowDown" || e.key === "Enter") {
          setOpen(true);
          return;
        }
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => Math.min(flat.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (flat[activeIdx]) selectAnalyte(flat[activeIdx]);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    },
    [open, flat, activeIdx, selectAnalyte]
  );

  // ⌘K to focus search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        !dropdownRef.current?.contains(e.target as Node) &&
        !inputRef.current?.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div className="page">
      {isDemo && <PrintDemoBand />}
      <Masthead />
      <Strip onClear={clearAll} hasData={selected != null} />

      <Picker
        ref={inputRef}
        dropdownRef={dropdownRef}
        search={search}
        setSearch={(v) => {
          setSearch(v);
          setActiveIdx(0);
          setSelected(null);
          setOpen(true);
        }}
        selected={selected}
        open={open}
        setOpen={setOpen}
        onKey={onKey}
        grouped={grouped}
        flat={flat}
        activeIdx={activeIdx}
        setActiveIdx={setActiveIdx}
        selectAnalyte={selectAnalyte}
        onClearSelection={() => {
          setSelected(null);
          setSearch("");
          setActiveIdx(0);
          setOpen(true);
          inputRef.current?.focus();
        }}
      />

      {selected ? (
        <>
          <StudyDetails study={study} onChange={updateStudy} />
          <PrintStudyLine analyte={selected} study={study} />
          <AnalyteCard analyte={selected} />

          {isQual ? (
            <>
              <SectionHeader
                num="04"
                title="Paired Results"
              />

              {isDemo && (
                <div className="demo-band">
                  Demo data · not QC or patient results
                </div>
              )}

              <QualTable rows={qualRows} updateRow={updateQualRow} />

              <TableActions
                onClear={onClearRows}
                onAddRow={addRow}
                rowCount={qualRows.length}
                atMax={qualRows.length >= MAX_ROWS}
                onPrint={onPrint}
                count={
                  qualRows.filter((r) => r.old !== "" && r.new !== "").length
                }
              />

              {qualSummary && (
                <QualVerdictBanner
                  key={`${qualSummary.overall}-${qualSummary.total}`}
                  summary={qualSummary}
                  showSig={showSig}
                  demo={isDemo}
                />
              )}
            </>
          ) : (
            <>
            <SectionHeader
              num="04"
              title="QC Comparison"
              helper={
                <>
                  <kbd>Tab</kbd> across · <kbd>Enter</kbd> down
                </>
              }
            />

            {isDemo && (
              <div className="demo-band">
                Demo data · not QC or patient results
              </div>
            )}

            <QcTable
              rows={qcRows}
              results={qcResults}
              analyte={selected}
              updateRow={updateQcRow}
              onPaste={pasteQc}
            />

            <SectionHeader num="05" title="Patient Comparison" />

            <DataTable
              rows={rows}
              results={results}
              analyte={selected}
              updateRow={updateRow}
              onPaste={pasteRows}
            />

            <TableActions
              onClear={onClearRows}
              onAddRow={addRow}
              rowCount={rows.length}
              atMax={rows.length >= MAX_ROWS}
              onPrint={onPrint}
              count={results.filter(Boolean).length}
              noun="patient rows"
            />

            {anyNumericEntry && (
              <VerdictBanner
                key={`${summary?.overall ?? "NONE"}-${summary?.total ?? 0}-${unchecked > 0 ? "unchecked" : "ok"}`}
                summary={summary}
                qc={qcResults}
                showSig={showSig}
                demo={isDemo}
                unchecked={unchecked}
              />
            )}
            </>
          )}

          <PrintSignature />
        </>
      ) : (
        <EmptyState />
      )}

      <Colophon />
      <PrintFooter printedAt={printedAt} />

      <TweaksPanel
        theme={theme}
        density={density}
        showSig={showSig}
        onThemeChange={setTheme}
        onDensityChange={setDensity}
        onShowSigChange={setShowSig}
        onDemo={onDemo}
        canDemo={selected != null}
      />
    </div>
  );
}
