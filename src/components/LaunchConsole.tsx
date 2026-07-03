"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { fetchDevices, getCachedDevices, type Device } from "@/lib/deviceCache";
import { saveJob, loadJob, clearJob, now } from "@/lib/jobPersistence";
import { useIbmToken } from "@/lib/IbmTokenContext";
import { addToHistory } from "@/lib/jobHistory";

const JOB_KEY = "console";

const DEFAULT_QASM = `OPENQASM 2.0;
include "qelib1.inc";
qreg q[2];
creg c[2];
h q[0];
cx q[0],q[1];
measure q[0] -> c[0];
measure q[1] -> c[1];`;

type DebugIssue = {
  severity: "ERROR" | "WARNING" | "INFO";
  check: string;
  message: string;
  fix: string;
};

type DebugCircuitResponse = {
  circuit_stats: {
    qubits: number;
    classical_bits: number;
    depth: number;
    gate_counts: Record<string, number>;
  };
  backend_info: {
    min_t2_us?: number;
    avg_t2_us?: number;
    estimated_exec_us?: number;
  };
  issues: DebugIssue[];
  error_count: number;
  warning_count: number;
  info_count: number;
  summary: string;
  safe_to_submit: boolean;
};

type SubmitJobResponse = {
  job_id: string;
  status: string;
  device: string;
  shots: number;
  note: string;
};

type JobStatusResponse = {
  job_id: string;
  status: string;
  backend: string;
  queue_position?: number;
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

type JobPhase = "idle" | "submitting" | "queued" | "running" | "done" | "error";

type PersistedLaunch = {
  qasm: string;
  qasmVersion: 2 | 3;
  selectedDevice: string;
  submission: SubmitJobResponse;
  result?: JobResultsResponse;
};

const POLL_INTERVAL_MS = 4000;
const MAX_HISTOGRAM_BARS = 16;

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
// mount-effect can call it the same way — see the identical fix in GroverConsole.
async function pollLaunchJob(
  jobId: string,
  runId: number,
  runIdRef: { current: number },
  persistedData: Omit<PersistedLaunch, "result">,
  ibmToken: string | null,
  setStatusInfo: (s: JobStatusResponse) => void,
  setResult: (r: JobResultsResponse) => void,
  setJobPhase: (p: JobPhase) => void,
  setJobError: (m: string) => void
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
      setJobPhase("done");
      saveJob<PersistedLaunch>(JOB_KEY, {
        jobId,
        submittedAt: now(),
        data: { ...persistedData, result: results },
      });
      addToHistory({
        jobId,
        tool: "console",
        backend: results.backend,
        status: "DONE",
        timestamp: now(),
        summary: `Custom circuit (${Object.keys(results.counts).length} outcomes)`,
        resultSummary: `${results.total_shots} shots`,
      });
      return;
    }
    if (status.status === "ERROR" || status.status === "CANCELLED") {
      setJobError(status.error_message ?? `Job ${status.status.toLowerCase()}`);
      setJobPhase("error");
      clearJob(JOB_KEY);
      addToHistory({
        jobId,
        tool: "console",
        backend: persistedData.selectedDevice,
        status: status.status,
        timestamp: now(),
        summary: "Custom circuit",
      });
      return;
    }
    setJobPhase(status.status === "RUNNING" ? "running" : "queued");
  }
}

const SEVERITY_STYLE: Record<DebugIssue["severity"], string> = {
  ERROR: "border-red-400/30 bg-red-400/5 text-red-300",
  WARNING: "border-amber-400/30 bg-amber-400/5 text-amber-300",
  INFO: "border-sky-400/30 bg-sky-400/5 text-sky-300",
};

export default function LaunchConsole() {
  const { token: ibmToken } = useIbmToken();
  const [qasm, setQasm] = useState(DEFAULT_QASM);
  const [qasmVersion, setQasmVersion] = useState<2 | 3>(2);

  const [devices, setDevices] = useState<Device[] | null>(getCachedDevices());
  const [devicesLoading, setDevicesLoading] = useState(!getCachedDevices());
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);

  const [shots, setShots] = useState(1024);

  const [debugResult, setDebugResult] = useState<DebugCircuitResponse | null>(null);
  const [debugLoading, setDebugLoading] = useState(false);
  const [debugError, setDebugError] = useState<string | null>(null);
  const [checkedAgainstDevice, setCheckedAgainstDevice] = useState<string | null>(null);

  const [jobPhase, setJobPhase] = useState<JobPhase>("idle");
  const [submission, setSubmission] = useState<SubmitJobResponse | null>(null);
  const [statusInfo, setStatusInfo] = useState<JobStatusResponse | null>(null);
  const [result, setResult] = useState<JobResultsResponse | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);

  const runIdRef = useRef(0);
  const isJobBusy = jobPhase === "submitting" || jobPhase === "queued" || jobPhase === "running";

  useEffect(() => {
    if (getCachedDevices()) return;
    let cancelled = false;
    fetchDevices(ibmToken)
      .then((d) => {
        if (!cancelled) setDevices(d);
      })
      .catch((e) => {
        if (!cancelled) setDevicesError(e instanceof Error ? e.message : "Failed to load devices");
      })
      .finally(() => {
        if (!cancelled) setDevicesLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Mount-only: skips entirely if another page already warmed the cache.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resume a job that was still in flight when the page was last closed —
  // otherwise a refresh mid-poll silently loses track of a real running job.
  useEffect(() => {
    async function resume() {
      const persisted = loadJob<PersistedLaunch>(JOB_KEY);
      if (!persisted) return;

      const { qasm: savedQasm, qasmVersion: savedVersion, selectedDevice: savedDevice, submission: sub, result: cachedResult } =
        persisted.data;
      setQasm(savedQasm);
      setQasmVersion(savedVersion);
      setSelectedDevice(savedDevice);
      setSubmission(sub);

      if (cachedResult) {
        setResult(cachedResult);
        setJobPhase("done");
        return;
      }

      const runId = ++runIdRef.current;
      setJobPhase("queued");
      await pollLaunchJob(
        persisted.jobId,
        runId,
        runIdRef,
        { qasm: savedQasm, qasmVersion: savedVersion, selectedDevice: savedDevice, submission: sub },
        ibmToken,
        setStatusInfo,
        setResult,
        setJobPhase,
        setJobError
      );
    }

    resume().catch((e) => {
      setJobError(e instanceof Error ? e.message : "Failed to resume job");
      setJobPhase("error");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkCircuit = async () => {
    setDebugLoading(true);
    setDebugError(null);
    try {
      const data = await fetchJson<DebugCircuitResponse>("/api/debug-circuit", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...tokenHeaders(ibmToken) },
        body: JSON.stringify({
          qasm_string: qasm,
          device_name: selectedDevice ?? "",
          qasm_version: qasmVersion,
        }),
      });
      setDebugResult(data);
      setCheckedAgainstDevice(selectedDevice);
    } catch (e) {
      setDebugError(e instanceof Error ? e.message : "Failed to check circuit");
      setDebugResult(null);
    } finally {
      setDebugLoading(false);
    }
  };

  const submitJob = async () => {
    if (!selectedDevice) return;
    const runId = ++runIdRef.current;
    setResult(null);
    setStatusInfo(null);
    setJobError(null);
    setJobPhase("submitting");
    clearJob(JOB_KEY);

    try {
      const sub = await fetchJson<SubmitJobResponse>("/api/submit-job", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...tokenHeaders(ibmToken) },
        body: JSON.stringify({
          device_name: selectedDevice,
          qasm_string: qasm,
          shots,
          qasm_version: qasmVersion,
        }),
      });
      if (runIdRef.current !== runId) return;
      setSubmission(sub);
      setJobPhase("queued");
      const persistedData = {
        qasm,
        qasmVersion,
        selectedDevice,
        submission: sub,
      };
      saveJob<PersistedLaunch>(JOB_KEY, {
        jobId: sub.job_id,
        submittedAt: now(),
        data: persistedData,
      });
      await pollLaunchJob(
        sub.job_id,
        runId,
        runIdRef,
        persistedData,
        ibmToken,
        setStatusInfo,
        setResult,
        setJobPhase,
        setJobError
      );
    } catch (e) {
      if (runIdRef.current !== runId) return;
      setJobError(e instanceof Error ? e.message : "Failed to submit job");
      setJobPhase("error");
    }
  };

  const needsRecheck = debugResult !== null && checkedAgainstDevice !== selectedDevice;
  const canSubmit =
    qasm.trim().length > 0 &&
    selectedDevice !== null &&
    debugResult?.safe_to_submit === true &&
    !needsRecheck;

  const submitDisabledReason = !selectedDevice
    ? "Select a backend first"
    : !debugResult
      ? "Check the circuit first"
      : needsRecheck
        ? "Backend changed — recheck the circuit"
        : !debugResult.safe_to_submit
          ? `Fix ${debugResult.error_count} error(s) before submitting`
          : null;

  const sortedCounts = result
    ? Object.entries(result.counts).sort((a, b) => b[1] - a[1])
    : [];
  const shownCounts = sortedCounts.slice(0, MAX_HISTOGRAM_BARS);
  const hiddenCount = sortedCounts.length - shownCounts.length;
  const maxCount = shownCounts.length ? shownCounts[0][1] : 1;

  return (
    <div className="space-y-6">
      {/* QASM input */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
            Circuit
          </h2>
          <div className="flex gap-2">
            {[2, 3].map((v) => (
              <button
                key={v}
                onClick={() => setQasmVersion(v as 2 | 3)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  qasmVersion === v
                    ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300"
                    : "border-white/10 text-zinc-500 hover:border-white/20"
                }`}
              >
                QASM {v}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={qasm}
          onChange={(e) => {
            setQasm(e.target.value);
            setDebugResult(null);
          }}
          spellCheck={false}
          rows={12}
          className="mt-4 w-full rounded-lg border border-white/10 bg-black/40 p-4 font-mono text-sm text-zinc-200 outline-none focus:border-cyan-400/40"
        />

        <button
          onClick={checkCircuit}
          disabled={debugLoading || qasm.trim().length === 0}
          className="mt-4 rounded-full border border-purple-400/40 bg-purple-400/10 px-6 py-2.5 text-sm font-semibold text-purple-300 transition-colors hover:border-purple-300 hover:bg-purple-400/20 disabled:opacity-50"
        >
          {debugLoading ? "Checking…" : "Check Circuit"}
        </button>

        {debugError && (
          <p className="mt-3 text-xs text-red-400">{debugError}</p>
        )}

        <AnimatePresence>
          {debugResult && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-5"
            >
              <div
                className={`rounded-lg border px-4 py-3 text-sm ${
                  debugResult.error_count > 0
                    ? "border-red-400/30 bg-red-400/5 text-red-300"
                    : debugResult.warning_count > 0
                      ? "border-amber-400/30 bg-amber-400/5 text-amber-300"
                      : "border-emerald-400/30 bg-emerald-400/5 text-emerald-300"
                }`}
              >
                {debugResult.error_count === 0 && debugResult.warning_count === 0
                  ? "✓ "
                  : ""}
                {debugResult.summary}
              </div>

              <div className="mt-3 flex flex-wrap gap-4 text-xs text-zinc-500">
                <span>{debugResult.circuit_stats.qubits} qubits</span>
                <span>{debugResult.circuit_stats.classical_bits} classical bits</span>
                <span>depth {debugResult.circuit_stats.depth}</span>
                {debugResult.backend_info.estimated_exec_us !== undefined && (
                  <span>
                    est. {debugResult.backend_info.estimated_exec_us} µs exec
                    {debugResult.backend_info.min_t2_us !== undefined &&
                      ` vs. ${debugResult.backend_info.min_t2_us} µs T2`}
                  </span>
                )}
              </div>

              {debugResult.issues.length > 0 && (
                <div className="mt-3 space-y-2">
                  {debugResult.issues.map((issue, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-3 text-xs ${SEVERITY_STYLE[issue.severity]}`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>{issue.severity}</span>
                        <span className="font-mono text-[10px] opacity-60">
                          {issue.check}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-300">{issue.message}</p>
                      <p className="mt-1 text-zinc-500">Fix: {issue.fix}</p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Backend + shots */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
        <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
          Backend
        </h2>

        {devicesLoading && (
          <p className="mt-4 text-xs text-zinc-500">
            Fetching live device data — this can take 10–30 seconds…
          </p>
        )}
        {devicesError && <p className="mt-4 text-xs text-red-400">{devicesError}</p>}

        {devices && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {devices.map((device) => (
              <button
                key={device.name}
                onClick={() => setSelectedDevice(device.name)}
                className={`rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                  selectedDevice === device.name
                    ? "border-cyan-400/60 bg-cyan-400/15"
                    : "border-white/10 hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-medium text-white">{device.name}</span>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      device.status === "online" ? "bg-emerald-400" : "bg-red-400"
                    }`}
                  />
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {device.num_qubits} qubits · {device.pending_jobs} queued
                  {device.avg_cx_error != null &&
                    ` · ${(device.avg_cx_error * 100).toFixed(2)}% err`}
                </p>
              </button>
            ))}
          </div>
        )}

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-zinc-300">Shots</p>
            <span className="font-mono text-sm text-zinc-400">{shots}</span>
          </div>
          <input
            type="range"
            min={100}
            max={8192}
            step={100}
            value={shots}
            onChange={(e) => setShots(Number(e.target.value))}
            className="mt-2 w-full accent-cyan-400"
          />
        </div>

        <button
          onClick={submitJob}
          disabled={!canSubmit || isJobBusy}
          className="mt-6 w-full rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 py-3 text-sm font-semibold text-black shadow-[0_0_24px_rgba(56,189,248,0.35)] transition-transform hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
        >
          {isJobBusy ? "Running on real hardware…" : "Submit to IBM"}
        </button>

        {!canSubmit && !isJobBusy && submitDisabledReason && (
          <p className="mt-2 text-center text-xs text-zinc-600">{submitDisabledReason}</p>
        )}

        <AnimatePresence mode="wait">
          {isJobBusy && (
            <motion.p
              key={jobPhase}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3 text-center text-xs text-zinc-500"
            >
              {jobPhase === "submitting" && "Submitting circuit…"}
              {jobPhase === "queued" &&
                (statusInfo?.queue_position !== undefined
                  ? `Queued — ${statusInfo.queue_position} job${statusInfo.queue_position === 1 ? "" : "s"} ahead of yours`
                  : "Queued on real hardware…")}
              {jobPhase === "running" && "Executing on real qubits…"}
            </motion.p>
          )}
        </AnimatePresence>

        {jobPhase === "error" && jobError && (
          <p className="mt-3 text-center text-xs text-red-400">{jobError}</p>
        )}
      </div>

      {/* Results */}
      {(isJobBusy || result) && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
          <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
            Results
          </h2>

          {isJobBusy && (
            <div className="mt-8 flex flex-col items-center justify-center gap-3 pb-4">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-400" />
              <p className="text-xs text-zinc-500">Waiting on quantum hardware…</p>
            </div>
          )}

          {result && submission && jobPhase === "done" && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4"
            >
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <Stat label="Device" value={result.backend} mono />
                <Stat label="Job ID" value={result.job_id} mono truncate />
                <Stat label="Shots" value={String(result.total_shots)} />
                <Stat label="Outcomes" value={String(sortedCounts.length)} />
              </div>

              <div className="mt-6 flex h-40 items-end gap-2">
                {shownCounts.map(([bitstring, count]) => (
                  <div key={bitstring} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-[10px] text-zinc-500">{count}</span>
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max((count / maxCount) * 100, 2)}%` }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                      className="w-full rounded-t-sm bg-gradient-to-t from-cyan-500 to-purple-400"
                      style={{ minHeight: 2 }}
                    />
                    <span className="font-mono text-[10px] text-zinc-500">{bitstring}</span>
                  </div>
                ))}
              </div>
              {hiddenCount > 0 && (
                <p className="mt-2 text-center text-xs text-zinc-600">
                  +{hiddenCount} more outcome{hiddenCount === 1 ? "" : "s"} not shown
                </p>
              )}
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  mono,
  truncate,
}: {
  label: string;
  value: string;
  mono?: boolean;
  truncate?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/5 bg-black/20 p-3">
      <p className="text-[10px] uppercase tracking-wider text-zinc-500">{label}</p>
      <p
        className={`mt-1 text-sm text-zinc-200 ${mono ? "font-mono" : ""} ${
          truncate ? "truncate" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
