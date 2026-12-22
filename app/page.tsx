"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { flushSync } from "react-dom";
import { TEA_DATA, type Analyte } from "./tea-data";
import { Masthead } from "./_components/Masthead";
import { Strip } from "./_components/Strip";
import { Picker } from "./_components/Picker";
import { AnalyteCard } from "./_components/AnalyteCard";
import { SectionHeader } from "./_components/SectionHeader";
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
import { demoValuesFor, todayISO } from "./_components/utils";
import { parseNum, isInvalidEntry, MAX_ROWS } from "./entry";
import type { Row, Result } from "./_components/types";
import {
  emptyQualRows,
  summarizeQualitative,
  type QualRow,
} from "./qualitative";
import {
  SAMPLE_OPTIONS,
  defaultSample,
  judgePair,
  rangeSide,
  sampleKind,
  summarizeNumeric,
  type SampleLabel,
} from "./numeric";

const ROW_COUNT = 10;
const EMPTY_ROWS = (qcLevels: number): Row[] =>
  Array.from({ length: ROW_COUNT }, (_, i) => ({
    sample: defaultSample(i, qcLevels),
    old: "",
    new: "",
  }));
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
  rows: Row[];
  qualRows: QualRow[];
  study: StudyInfo;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";

// Returns null for anything missing, stale or malformed.
function parseSession(raw: string | null): SavedSession | null {
  if (!raw) return null;
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(d) || d.v !== 1 || !isStr(d.analyte)) return null;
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
  const rows: Row[] = rawRows.map((r, i) => ({
    sample: isSample(r.sample)
      ? r.sample
      : defaultSample(i, analyte.qcLevels),
    old: r.old as string,
    new: r.new as string,
  }));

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
  return { analyte, rows, qualRows, study };
}

export default function Page() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Analyte | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [rows, setRows] = useState<Row[]>(() => EMPTY_ROWS(0));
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
            v: 1,
            analyte: selected.name,
            rows,
            qualRows,
            study,
          })
        );
      }
    } catch {
      // ignore (storage full or unavailable)
    }
  }, [sessionLoaded, isDemo, selected, rows, qualRows, study]);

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

  // Derived: results (preserves null for positional indexing)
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
        kind: sampleKind(r.sample),
      };
    });
  }, [rows, selected]);

  const isQual = selected?.criterion === "Qualitative";

  const qualSummary = useMemo(
    () => (isQual ? summarizeQualitative(qualRows) : null),
    [isQual, qualRows]
  );

  // Rows that cannot be evaluated: a non-numeric entry, or only one side filled
  const { unread, incomplete } = useMemo(() => {
    let unread = 0;
    let incomplete = 0;
    rows.forEach((r) => {
      if (isInvalidEntry(r.old) || isInvalidEntry(r.new)) unread++;
      else if ((r.old.trim() === "") !== (r.new.trim() === "")) incomplete++;
    });
    return { unread, incomplete };
  }, [rows]);

  // Derived: summary with worst drift
  const summary = useMemo(() => {
    const valid = results.filter((r): r is Result => r !== null);
    return summarizeNumeric(
      valid.map(({ kind, outcome, pctDiff, oldSide }) => ({
        kind,
        outcome,
        pctDiff,
        oldSide,
      }))
    );
  }, [results]);

  // Actions
  const selectAnalyte = useCallback(
    (a: Analyte) => {
      if (a.name !== selected?.name) {
        setRows(EMPTY_ROWS(a.qcLevels));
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
    setRows(EMPTY_ROWS(0));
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

  const updateRow = (
    i: number,
    field: "old" | "new" | "sample",
    val: string
  ) => {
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
      const demo = demoValuesFor(selected);
      setRows(
        demo
          .slice(0, ROW_COUNT)
          .map((r, i) => ({
            sample: rows[i]?.sample ?? defaultSample(i, qcLevels),
            old: String(r.old),
            new: String(r.new),
          }))
      );
      setIsDemo(true);
    }
  };

  const onClearRows = () => {
    setIsDemo(false);
    if (isQual) setQualRows(EMPTY_QUAL_ROWS(qcLevels));
    else setRows(EMPTY_ROWS(qcLevels));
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
          ...Array.from({ length: extra }, (_, k) => ({
            sample: defaultSample(prev.length + k, qcLevels),
            old: "",
            new: "",
          })),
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
        while (copy.length <= t)
          copy.push({
            sample: defaultSample(copy.length, qcLevels),
            old: "",
            new: "",
          });
        if (cells.length >= 2) {
          copy[t] = { sample: copy[t].sample, old: cells[0], new: cells[1] };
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
                helper={
                  <>
                    Enter the old and new lot call for each QC level and
                    patient sample.
                  </>
                }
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
              title="Paired Values"
              helper={
                <>
                  Enter <kbd>old</kbd> and <kbd>new</kbd> lot results. Press{" "}
                  <kbd>Tab</kbd> to advance.
                </>
              }
            />

            {isDemo && (
              <div className="demo-band">
                Demo data · not QC or patient results
              </div>
            )}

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
            />

            {(summary || unread + incomplete > 0) && (
              <VerdictBanner
                key={`${summary?.overall ?? "NONE"}-${summary?.total ?? 0}-${unread + incomplete > 0 ? "unchecked" : "ok"}`}
                summary={summary}
                showSig={showSig}
                demo={isDemo}
                unread={unread}
                incomplete={incomplete}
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
