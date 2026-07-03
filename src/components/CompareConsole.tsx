"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { fetchDevices, type Device } from "@/lib/deviceCache";
import { useIbmToken } from "@/lib/IbmTokenContext";

type SortBy = "cx_error" | "queue" | "qubits" | "combined";

const SORT_OPTIONS: { id: SortBy; label: string }[] = [
  { id: "cx_error", label: "Lowest error" },
  { id: "queue", label: "Shortest queue" },
  { id: "qubits", label: "Most qubits" },
  { id: "combined", label: "Best combined" },
];

// Mirrors the "note" text compare_devices returns per sort_by. Derived
// client-side (rather than read from the fetch response) because sort
// switches re-rank locally without a new request — see sortDevices below.
const SORT_NOTES: Record<SortBy, string> = {
  cx_error: "Rank 1 = lowest 2-qubit gate error (highest quality)",
  queue: "Rank 1 = fewest pending jobs (shortest wait)",
  qubits: "Rank 1 = most qubits (largest machine)",
  combined:
    "Rank 1 = best blend of quality (70%) and availability (30%). Score is min-max normalised across current devices.",
};

// compare_devices already fetches every calibration field regardless of
// sort_by, so once we have one response we can re-rank client-side instantly
// instead of re-hitting a ~10-30s live IBM API call on every sort click.
// This mirrors server.py's compare_devices sort logic exactly.
function sortDevices(devices: Device[], sortBy: SortBy): Device[] {
  let sorted: Device[];

  if (sortBy === "cx_error") {
    sorted = [...devices].sort(
      (a, b) => (a.avg_cx_error ?? Infinity) - (b.avg_cx_error ?? Infinity)
    );
  } else if (sortBy === "queue") {
    sorted = [...devices].sort(
      (a, b) => (a.pending_jobs ?? Infinity) - (b.pending_jobs ?? Infinity)
    );
  } else if (sortBy === "qubits") {
    sorted = [...devices].sort((a, b) => b.num_qubits - a.num_qubits);
  } else {
    const cxVals = devices
      .map((d) => d.avg_cx_error)
      .filter((v): v is number => v != null);
    const qVals = devices
      .map((d) => d.pending_jobs)
      .filter((v): v is number => v != null);
    const minCx = cxVals.length ? Math.min(...cxVals) : 0;
    const maxCx = cxVals.length ? Math.max(...cxVals) : 1;
    const minQ = qVals.length ? Math.min(...qVals) : 0;
    const maxQ = qVals.length ? Math.max(...qVals) : 1;
    const cxRange = maxCx - minCx || 1;
    const qRange = maxQ - minQ || 1;

    sorted = devices
      .map((d) => {
        const normCx = d.avg_cx_error != null ? (d.avg_cx_error - minCx) / cxRange : 1;
        const normQ = d.pending_jobs != null ? (d.pending_jobs - minQ) / qRange : 1;
        return {
          ...d,
          combined_score: Math.round((0.7 * normCx + 0.3 * normQ) * 10000) / 10000,
        };
      })
      .sort((a, b) => (a.combined_score ?? Infinity) - (b.combined_score ?? Infinity));
  }

  return sorted.map((d, i) => ({ ...d, rank: i + 1 }));
}

function formatPct(v?: number) {
  return v != null ? `${(v * 100).toFixed(2)}%` : "—";
}

function formatUs(v?: number) {
  return v != null ? `${v} µs` : "—";
}

export default function CompareConsole() {
  const { token: ibmToken } = useIbmToken();
  const [sortBy, setSortBy] = useState<SortBy>("cx_error");
  const [rawDevices, setRawDevices] = useState<Device[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Bumping this re-runs the effect below to force a live re-fetch.
  // Sort changes don't touch it — those just re-rank the data already in hand.
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const devices = await fetchDevices(ibmToken);
        if (cancelled) return;
        setRawDevices(devices);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load devices");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey, ibmToken]);

  const devices = rawDevices ? sortDevices(rawDevices, sortBy) : null;

  return (
    <div>
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="flex flex-wrap justify-center gap-2">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setSortBy(opt.id)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                sortBy === opt.id
                  ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300"
                  : "border-white/10 text-zinc-400 hover:border-white/20"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          disabled={loading}
          className="rounded-full border border-white/10 px-4 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-white/20 disabled:opacity-40"
        >
          {loading ? "Refreshing…" : "Refresh live data"}
        </button>
      </div>

      {!loading && (
        <p className="mt-4 text-center text-xs text-zinc-500">
          {SORT_NOTES[sortBy]}
        </p>
      )}

      {loading && (
        <div className="mt-12 flex flex-col items-center justify-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-400" />
          <p className="text-xs text-zinc-500">
            Fetching live calibration data from every device — this can take
            10–30 seconds.
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="mt-12 text-center text-sm text-red-400">{error}</div>
      )}

      {devices && !loading && !error && (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((device, i) => {
            const isBest = device.rank === 1;
            return (
              <motion.div
                key={device.name}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: i * 0.06 }}
                className={`relative rounded-2xl border p-5 backdrop-blur-sm ${
                  isBest
                    ? "border-cyan-400/50 bg-gradient-to-b from-cyan-400/10 to-purple-400/5 shadow-[0_0_24px_rgba(56,189,248,0.2)]"
                    : "border-white/10 bg-white/[0.03]"
                }`}
              >
                {isBest && (
                  <span className="absolute -top-3 left-5 rounded-full bg-gradient-to-r from-cyan-400 to-purple-400 px-3 py-1 text-[10px] font-semibold text-black">
                    BEST
                  </span>
                )}

                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-zinc-500">
                    #{device.rank}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        device.status === "online"
                          ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                          : "bg-red-400"
                      }`}
                    />
                    <span
                      className={`text-xs ${
                        device.status === "online" ? "text-emerald-300" : "text-red-300"
                      }`}
                    >
                      {device.status}
                    </span>
                  </span>
                </div>

                <h3 className="mt-3 font-mono text-lg font-semibold text-white">
                  {device.name}
                </h3>
                <p className="text-xs text-zinc-500">{device.num_qubits} qubits</p>

                <dl className="mt-4 grid grid-cols-2 gap-y-1.5 text-sm">
                  <dt className="text-zinc-500">CX error</dt>
                  <dd className="text-right text-zinc-200">
                    {formatPct(device.avg_cx_error)}
                  </dd>
                  <dt className="text-zinc-500">Readout error</dt>
                  <dd className="text-right text-zinc-200">
                    {formatPct(device.avg_readout_error)}
                  </dd>
                  <dt className="text-zinc-500">T1</dt>
                  <dd className="text-right text-zinc-200">
                    {formatUs(device.avg_t1_us)}
                  </dd>
                  <dt className="text-zinc-500">T2</dt>
                  <dd className="text-right text-zinc-200">
                    {formatUs(device.avg_t2_us)}
                  </dd>
                  <dt className="text-zinc-500">Queue</dt>
                  <dd className="text-right text-zinc-200">
                    {device.pending_jobs} jobs
                  </dd>
                  {device.combined_score != null && (
                    <>
                      <dt className="text-zinc-500">Combined score</dt>
                      <dd className="text-right text-cyan-300">
                        {device.combined_score}
                      </dd>
                    </>
                  )}
                </dl>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
