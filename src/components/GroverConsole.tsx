"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { saveJob, loadJob, clearJob, now } from "@/lib/jobPersistence";
import { useIbmToken } from "@/lib/IbmTokenContext";
import { addToHistory } from "@/lib/jobHistory";

const JOB_KEY = "grover";

type PersistedGrover = {
  submission: GroverSubmission;
  result?: JobResultsResponse;
};

type Phase = "idle" | "submitting" | "queued" | "running" | "done" | "error";

type GroverSubmission = {
  job_id: string;
  status: string;
  device: string;
  n_qubits: number;
  target_state: string;
  grover_iterations: number;
  shots: number;
  ideal_success_pct: number;
  note: string;
};

type JobStatusResponse = {
  job_id: string;
  status: string;
  backend: string;
  queue_position?: number;
  note?: string;
  error_message?: string;
};

type JobResultsResponse = {
  job_id: string;
  status: string;
  backend: string;
  total_shots: number;
  counts: Record<string, number>;
  note: string;
};

const POLL_INTERVAL_MS = 4000;

function allStates(nQubits: number) {
  return Array.from({ length: 2 ** nQubits }, (_, i) =>
    i.toString(2).padStart(nQubits, "0")
  );
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? `Request to ${url} failed`);
  }
  return data as T;
}

function tokenHeaders(ibmToken: string | null): Record<string, string> {
  return ibmToken ? { "X-IBM-Token": ibmToken } : {};
}

// Module-level (not component-scoped) so both a fresh submit and a resumed
// mount-effect can call it the same way — an effect calling a shared
// component-closure function directly trips this project's set-state-in-effect
// lint rule, but a plain imported function doesn't.
async function pollGroverJob(
  jobId: string,
  runId: number,
  runIdRef: { current: number },
  submission: GroverSubmission,
  ibmToken: string | null,
  setStatusInfo: (s: JobStatusResponse) => void,
  setResult: (r: JobResultsResponse) => void,
  setPhase: (p: Phase) => void,
  setErrorMessage: (m: string) => void
) {
  while (runIdRef.current === runId) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    if (runIdRef.current !== runId) return;

    const status = await fetchJson<JobStatusResponse>(`/api/jobs/${jobId}/status`, {
      headers: tokenHeaders(ibmToken),
    });
    if (runIdRef.current !== runId) return;
    setStatusInfo(status);

    if (status.status === "DONE") {
      const results = await fetchJson<JobResultsResponse>(`/api/jobs/${jobId}/results`, {
        headers: tokenHeaders(ibmToken),
      });
      if (runIdRef.current !== runId) return;
      setResult(results);
      setPhase("done");
      saveJob<PersistedGrover>(JOB_KEY, {
        jobId,
        submittedAt: now(),
        data: { submission, result: results },
      });
      addToHistory({
        jobId,
        tool: "grover",
        backend: results.backend,
        status: "DONE",
        timestamp: now(),
        summary: `Grover |${submission.target_state}⟩ search (${submission.n_qubits} qubits)`,
        resultSummary: `${Math.round(
          (results.counts[submission.target_state] / results.total_shots) * 1000
        ) / 10}% success`,
      });
      return;
    }

    if (status.status === "ERROR" || status.status === "CANCELLED") {
      setErrorMessage(status.error_message ?? `Job ${status.status.toLowerCase()}`);
      setPhase("error");
      clearJob(JOB_KEY);
      addToHistory({
        jobId,
        tool: "grover",
        backend: submission.device,
        status: status.status,
        timestamp: now(),
        summary: `Grover |${submission.target_state}⟩ search (${submission.n_qubits} qubits)`,
      });
      return;
    }

    setPhase(status.status === "RUNNING" ? "running" : "queued");
  }
}

export default function GroverConsole() {
  const { token: ibmToken } = useIbmToken();
  const [nQubits, setNQubits] = useState(3);
  const [targetState, setTargetState] = useState("111");
  const [phase, setPhase] = useState<Phase>("idle");
  const [submission, setSubmission] = useState<GroverSubmission | null>(null);
  const [statusInfo, setStatusInfo] = useState<JobStatusResponse | null>(null);
  const [result, setResult] = useState<JobResultsResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Bumped on every run — a stale poll loop from a previous run checks this
  // before touching state, so leaving the page or re-running never leaks
  // updates into a run nobody's watching anymore.
  const runIdRef = useRef(0);

  // Resume a job that was still in flight when the page was last closed —
  // otherwise a refresh mid-poll silently loses track of a real running job.
  useEffect(() => {
    async function resume() {
      const persisted = loadJob<PersistedGrover>(JOB_KEY);
      if (!persisted) return;

      const { submission: sub, result: cachedResult } = persisted.data;
      setNQubits(sub.n_qubits);
      setTargetState(sub.target_state);
      setSubmission(sub);

      if (cachedResult) {
        setResult(cachedResult);
        setPhase("done");
        return;
      }

      const runId = ++runIdRef.current;
      setPhase("queued");
      await pollGroverJob(
        persisted.jobId,
        runId,
        runIdRef,
        sub,
        ibmToken,
        setStatusInfo,
        setResult,
        setPhase,
        setErrorMessage
      );
    }

    resume().catch((e) => {
      setErrorMessage(e instanceof Error ? e.message : "Failed to resume job");
      setPhase("error");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const states = allStates(nQubits);
  const isBusy = phase === "submitting" || phase === "queued" || phase === "running";

  const handleNQubitsChange = (n: number) => {
    setNQubits(n);
    setTargetState(allStates(n)[allStates(n).length - 1]);
    setResult(null);
    setPhase("idle");
  };

  const runGrover = async () => {
    const runId = ++runIdRef.current;
    setResult(null);
    setStatusInfo(null);
    setErrorMessage(null);
    setPhase("submitting");
    clearJob(JOB_KEY);

    try {
      const sub = await fetchJson<GroverSubmission>("/api/grover", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...tokenHeaders(ibmToken) },
        body: JSON.stringify({ n_qubits: nQubits, target_state: targetState }),
      });
      if (runIdRef.current !== runId) return;
      setSubmission(sub);
      setPhase("queued");
      saveJob<PersistedGrover>(JOB_KEY, {
        jobId: sub.job_id,
        submittedAt: now(),
        data: { submission: sub },
      });
      await pollGroverJob(
        sub.job_id,
        runId,
        runIdRef,
        sub,
        ibmToken,
        setStatusInfo,
        setResult,
        setPhase,
        setErrorMessage
      );
    } catch (e) {
      if (runIdRef.current !== runId) return;
      setErrorMessage(e instanceof Error ? e.message : "Failed to submit job");
      setPhase("error");
    }
  };

  const actualSuccessPct =
    result && submission
      ? Math.round((result.counts[submission.target_state] / result.total_shots) * 1000) / 10
      : null;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      {/* Controls */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
        <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
          Configure your search
        </h2>

        <div className="mt-5">
          <p className="text-sm text-zinc-300">Qubits</p>
          <div className="mt-2 flex gap-2">
            {[2, 3].map((n) => (
              <button
                key={n}
                onClick={() => handleNQubitsChange(n)}
                disabled={isBusy}
                className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40 ${
                  nQubits === n
                    ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300"
                    : "border-white/10 text-zinc-400 hover:border-white/20"
                }`}
              >
                {n} qubits ({2 ** n} states)
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <p className="text-sm text-zinc-300">
            Pick the state to search for — Grover&apos;s will amplify it
          </p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {states.map((s) => (
              <button
                key={s}
                onClick={() => setTargetState(s)}
                disabled={isBusy}
                className={`rounded-lg border py-2 font-mono text-sm transition-colors disabled:opacity-40 ${
                  targetState === s
                    ? "border-purple-400/60 bg-purple-400/15 text-purple-300"
                    : "border-white/10 text-zinc-400 hover:border-white/20"
                }`}
              >
                |{s}⟩
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={runGrover}
          disabled={isBusy}
          className="mt-8 w-full rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 py-3 text-sm font-semibold text-black shadow-[0_0_24px_rgba(56,189,248,0.35)] transition-transform hover:scale-[1.02] disabled:opacity-60 disabled:hover:scale-100"
        >
          {isBusy ? "Running on real hardware…" : "Run on real hardware"}
        </button>

        <AnimatePresence mode="wait">
          {phase !== "idle" && phase !== "done" && phase !== "error" && (
            <motion.p
              key={phase}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3 text-center text-xs text-zinc-500"
            >
              {phase === "submitting" &&
                "Submitting circuit to the least-busy backend…"}
              {phase === "queued" &&
                (statusInfo?.queue_position !== undefined
                  ? `Queued — ${statusInfo.queue_position} job${statusInfo.queue_position === 1 ? "" : "s"} ahead of yours`
                  : "Queued on real hardware…")}
              {phase === "running" && "Executing on real qubits…"}
            </motion.p>
          )}
        </AnimatePresence>

        {phase === "error" && errorMessage && (
          <p className="mt-3 text-center text-xs text-red-400">{errorMessage}</p>
        )}

        <p className="mt-4 text-xs text-zinc-600">
          Runs on real IBM hardware — queue times vary from seconds to
          several minutes depending on device load.
        </p>
      </div>

      {/* Results */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
        <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
          Results
        </h2>

        {!result && phase === "idle" && (
          <div className="flex h-64 items-center justify-center text-center text-sm text-zinc-600">
            Run a search to see the measurement histogram from real qubits.
          </div>
        )}

        {isBusy && (
          <div className="flex h-64 flex-col items-center justify-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-400" />
            <p className="text-xs text-zinc-500">Waiting on quantum hardware…</p>
          </div>
        )}

        {phase === "error" && (
          <div className="flex h-64 items-center justify-center text-center text-sm text-red-400">
            {errorMessage}
          </div>
        )}

        {result && submission && phase === "done" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Stat label="Device" value={result.backend} mono />
              <Stat label="Job ID" value={result.job_id} mono truncate />
              <Stat label="Iterations" value={String(submission.grover_iterations)} />
              <Stat label="Shots" value={String(result.total_shots)} />
              <Stat
                label="Ideal success"
                value={`${submission.ideal_success_pct}%`}
              />
              <Stat
                label="Actual success"
                value={`${actualSuccessPct}%`}
                highlight
              />
            </div>

            <div className="mt-6 flex h-40 items-end gap-2">
              {Object.entries(result.counts).map(([state, count]) => {
                const heightPct = (count / result.total_shots) * 100;
                const isTarget = state === submission.target_state;
                return (
                  <div
                    key={state}
                    className="flex flex-1 flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] text-zinc-500">{count}</span>
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max(heightPct, 2)}%` }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className={`w-full rounded-t-sm ${
                        isTarget
                          ? "bg-gradient-to-t from-cyan-500 to-purple-400 shadow-[0_0_12px_rgba(56,189,248,0.5)]"
                          : "bg-white/10"
                      }`}
                      style={{ minHeight: 2 }}
                    />
                    <span
                      className={`font-mono text-[10px] ${
                        isTarget ? "text-cyan-300" : "text-zinc-600"
                      }`}
                    >
                      {state}
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-xs text-zinc-500">
              |{submission.target_state}⟩ showed up in {actualSuccessPct}% of
              shots — {result.note}
            </p>
          </motion.div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  mono,
  highlight,
  truncate,
}: {
  label: string;
  value: string | number | null;
  mono?: boolean;
  highlight?: boolean;
  truncate?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/5 bg-black/20 p-3">
      <p className="text-[10px] uppercase tracking-wider text-zinc-500">
        {label}
      </p>
      <p
        className={`mt-1 text-sm ${mono ? "font-mono" : ""} ${
          highlight ? "text-cyan-300" : "text-zinc-200"
        } ${truncate ? "truncate" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}
