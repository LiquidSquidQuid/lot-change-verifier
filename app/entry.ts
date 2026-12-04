import type { Analyte } from "./tea-data";

// A plain decimal number only: "4.2", "-0.5", ".5", "12". Anything else
// ("4,2", "abc", "1e3", "5 mg") is rejected instead of being half-parsed.
export function parseNum(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}

export function isInvalidEntry(s: string): boolean {
  return s.trim() !== "" && parseNum(s) === null;
}

// The new-lot window that evaluate() accepts for a given old-lot value.
export function allowedRange(
  old: number,
  a: Analyte
): { lo: number; hi: number } | null {
  if (a.criterion === "Qualitative") return null;
  const pct = a.teaPct != null ? Math.abs(old) * a.teaPct : null;
  const fixed = a.teaFixed;
  let limit: number | null;
  if (a.criterion === "% only") limit = pct;
  else if (a.criterion === "Fixed only") limit = fixed;
  else limit = pct == null ? fixed : fixed == null ? pct : Math.max(pct, fixed);
  if (limit == null) return null;
  return { lo: old - limit, hi: old + limit };
}

// Clipboard text from a spreadsheet: rows split on newlines, cells on tabs.
// Returns null when the text is a single cell (let the browser paste it).
export function parsePaste(text: string): string[][] | null {
  const lines = text.replace(/\r/g, "").split("\n");
  while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
  if (lines.length === 0) return null;
  const grid = lines.map((l) => l.split("\t").map((c) => c.trim()));
  if (grid.length === 1 && grid[0].length === 1) return null;
  return grid;
}

export const MAX_ROWS = 60;
