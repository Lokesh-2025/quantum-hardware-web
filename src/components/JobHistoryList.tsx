"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { getHistory, clearHistory, type HistoryEntry } from "@/lib/jobHistory";

const TOOL_LABEL: Record<HistoryEntry["tool"], string> = {
  grover: "Grover's Search",
  vqe: "VQE Chemistry",
  console: "Launch Console",
};

const TOOL_STYLE: Record<HistoryEntry["tool"], string> = {
  grover: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  vqe: "border-purple-400/30 bg-purple-400/10 text-purple-300",
  console: "border-amber-400/30 bg-amber-400/10 text-amber-300",
};

export default function JobHistoryList() {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);

  useEffect(() => {
    async function load() {
      setEntries(getHistory());
    }
    load();
  }, []);

  const handleClear = () => {
    clearHistory();
    setEntries([]);
  };

  if (entries === null) return null;

  return (
    <div>
      {entries.length > 0 && (
        <div className="mb-6 flex items-center justify-between">
          <p className="text-xs text-zinc-500">
            Last {entries.length} job{entries.length === 1 ? "" : "s"} — stored
            in this browser only.
          </p>
          <button
            onClick={handleClear}
            className="rounded-full border border-red-400/30 px-4 py-1.5 text-xs text-red-300 transition-colors hover:border-red-400/50"
          >
            Clear history
          </button>
        </div>
      )}

      {entries.length === 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-sm text-zinc-500">
          No jobs yet — run something on Grover&apos;s Search, VQE Chemistry, or
          Launch Console and it&apos;ll show up here.
        </div>
      )}

      <div className="space-y-3">
        {entries.map((entry, i) => (
          <motion.div
            key={entry.jobId}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.03 }}
            className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <span
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${TOOL_STYLE[entry.tool]}`}
              >
                {TOOL_LABEL[entry.tool]}
              </span>
              <div>
                <p className="text-sm text-zinc-200">{entry.summary}</p>
                <p className="mt-0.5 font-mono text-xs text-zinc-500">
                  {entry.backend} · {entry.jobId}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-1">
              <span
                className={`text-xs font-medium ${
                  entry.status === "DONE" ? "text-emerald-300" : "text-red-300"
                }`}
              >
                {entry.status}
                {entry.resultSummary ? ` · ${entry.resultSummary}` : ""}
              </span>
              <span className="text-[11px] text-zinc-600">
                {new Date(entry.timestamp).toLocaleString()}
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
