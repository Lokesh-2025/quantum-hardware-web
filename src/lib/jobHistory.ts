// A running log of completed/failed jobs across all three consoles.
// localStorage only, capped at the last 20 — no backend store for now, so
// this is gone if the user clears browser data. That's an accepted v1
// tradeoff, not an oversight.
export type HistoryEntry = {
  jobId: string;
  tool: "grover" | "vqe" | "console";
  backend: string;
  status: string;
  timestamp: number;
  summary: string;
  resultSummary?: string;
};

const KEY = "qhw:history";
const MAX_ENTRIES = 20;

export function getHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function addToHistory(entry: HistoryEntry) {
  try {
    const existing = getHistory().filter((e) => e.jobId !== entry.jobId);
    const updated = [entry, ...existing].slice(0, MAX_ENTRIES);
    localStorage.setItem(KEY, JSON.stringify(updated));
  } catch {
    // localStorage unavailable — history just won't persist this run.
  }
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
