"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { saveJob, loadJob, clearJob, now } from "@/lib/jobPersistence";
import { useIbmToken } from "@/lib/IbmTokenContext";
import { addToHistory } from "@/lib/jobHistory";

const JOB_KEY = "vqe-hardware";

type PersistedVqeHardware = {
  submission: VqeHardwareSubmission;
  result?: JobResultsEstimator;
};

type Phase = "idle" | "optimizing" | "queued" | "running" | "done" | "error";

type VqeSimulatorResult = {
  molecule: string;
  backend: string;
  vqe_energy: number;
  exact_energy: number;
  error_hartree: number;
  error_mhartree: number;
  converged: boolean;
  iterations: number;
  optimal_params: number[];
  job_id: null;
  note: string;
};

type VqeHardwareSubmission = {
  molecule: string;
  backend: string;
  simulator_energy: number;
  exact_energy: number;
  simulator_iterations: number;
  optimal_params: number[];
  job_id: string;
  status: string;
  note: string;
};

type JobStatusResponse = {
  job_id: string;
  status: string;
  backend: string;
  queue_position?: number;
  error_message?: string;
};

type JobResultsEstimator = {
  job_id: string;
  status: string;
  backend: string;
  type: "estimator";
  expectation_value: number | number[];
  std_error: number | null;
  note: string;
};

const POLL_INTERVAL_MS = 4000;
const CHEMICAL_ACCURACY_MHA = 1.6;

const BACKENDS = [
  { id: "simulator", label: "Simulator (free)" },
  { id: "ibm_fez", label: "IBM Hardware — ibm_fez" },
];

function isHardwareResult(
  data: VqeSimulatorResult | VqeHardwareSubmission
): data is VqeHardwareSubmission {
  return data.job_id !== null;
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
// mount-effect can call it the same way — see the identical fix in GroverConsole.
async function pollHardwareJob(
  jobId: string,
  runId: number,
  runIdRef: { current: number },
  submission: VqeHardwareSubmission,
  ibmToken: string | null,
  setHwStatus: (s: JobStatusResponse) => void,
  setHwResult: (r: JobResultsEstimator) => void,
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
    setHwStatus(status);

    if (status.status === "DONE") {
      const results = await fetchJson<JobResultsEstimator>(`/api/jobs/${jobId}/results`, {
        headers: tokenHeaders(ibmToken),
      });
      if (runIdRef.current !== runId) return;
      setHwResult(results);
      setPhase("done");
      saveJob<PersistedVqeHardware>(JOB_KEY, {
        jobId,
        submittedAt: now(),
        data: { submission, result: results },
      });
      {
        const ev = Array.isArray(results.expectation_value)
          ? results.expectation_value[0]
          : results.expectation_value;
        addToHistory({
          jobId,
          tool: "vqe",
          backend: results.backend,
          status: "DONE",
          timestamp: now(),
          summary: `VQE ${submission.molecule} on ${submission.backend}`,
          resultSummary: `${ev.toFixed(6)} Ha`,
        });
      }
      return;
    }
    if (status.status === "ERROR" || status.status === "CANCELLED") {
      setErrorMessage(status.error_message ?? `Job ${status.status.toLowerCase()}`);
      setPhase("error");
      clearJob(JOB_KEY);
      addToHistory({
        jobId,
        tool: "vqe",
        backend: submission.backend,
        status: status.status,
        timestamp: now(),
        summary: `VQE ${submission.molecule} on ${submission.backend}`,
      });
      return;
    }
    setPhase(status.status === "RUNNING" ? "running" : "queued");
  }
}

function AccuracyGauge({ errorMHa }: { errorMHa: number }) {
  const max = Math.max(20, errorMHa * 1.3);
  const clamp = (v: number) => Math.min(100, (v / max) * 100);
  const achieved = errorMHa <= CHEMICAL_ACCURACY_MHA;

  return (
    <div className="mt-2">
      <div className="relative h-2 w-full rounded-full bg-white/10">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-purple-400/30"
          style={{ width: `${clamp(CHEMICAL_ACCURACY_MHA)}%` }}
        />
        <div
          className="absolute top-1/2 h-3 w-3 -translate-y-1/2 -translate-x-1/2 rounded-full border-2 border-black"
          style={{
            left: `${clamp(errorMHa)}%`,
            background: achieved ? "#34d399" : "#fbbf24",
          }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
        <span>0 mHa</span>
        <span>chemical accuracy: {CHEMICAL_ACCURACY_MHA} mHa</span>
        <span>{max.toFixed(1)} mHa</span>
      </div>
    </div>
  );
}

export default function VqeConsole() {
  const { token: ibmToken } = useIbmToken();
  const [backend, setBackend] = useState("simulator");
  const [maxIterations, setMaxIterations] = useState(150);
  const [phase, setPhase] = useState<Phase>("idle");
  const [simResult, setSimResult] = useState<VqeSimulatorResult | null>(null);
  const [hwSubmission, setHwSubmission] = useState<VqeHardwareSubmission | null>(null);
  const [hwStatus, setHwStatus] = useState<JobStatusResponse | null>(null);
  const [hwResult, setHwResult] = useState<JobResultsEstimator | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runIdRef = useRef(0);

  const isHardware = backend !== "simulator";
  const isBusy = phase === "optimizing" || phase === "queued" || phase === "running";

  const hwEnergy = hwResult
    ? Array.isArray(hwResult.expectation_value)
      ? hwResult.expectation_value[0]
      : hwResult.expectation_value
    : null;
  const hwErrorMHartree =
    hwEnergy !== null && hwSubmission
      ? Math.abs(hwEnergy - hwSubmission.exact_energy) * 1000
      : null;

  // Resume a hardware job that was still in flight when the page was last
  // closed — the simulator path is synchronous so there's nothing to resume.
  useEffect(() => {
    async function resume() {
      const persisted = loadJob<PersistedVqeHardware>(JOB_KEY);
      if (!persisted) return;

      const { submission: sub, result: cachedResult } = persisted.data;
      setBackend(sub.backend);
      setHwSubmission(sub);

      if (cachedResult) {
        setHwResult(cachedResult);
        setPhase("done");
        return;
      }

      const runId = ++runIdRef.current;
      setPhase("queued");
      await pollHardwareJob(
        persisted.jobId,
        runId,
        runIdRef,
        sub,
        ibmToken,
        setHwStatus,
        setHwResult,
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

  const runVqe = async () => {
    const runId = ++runIdRef.current;
    setSimResult(null);
    setHwSubmission(null);
    setHwStatus(null);
    setHwResult(null);
    setErrorMessage(null);
    setPhase("optimizing");
    clearJob(JOB_KEY);

    try {
      const data = await fetchJson<VqeSimulatorResult | VqeHardwareSubmission>(
        "/api/vqe",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...tokenHeaders(ibmToken) },
          body: JSON.stringify({
            molecule: "H2",
            backend_name: backend,
            max_iterations: maxIterations,
          }),
        }
      );
      if (runIdRef.current !== runId) return;

      if (isHardwareResult(data)) {
        setHwSubmission(data);
        setPhase("queued");
        saveJob<PersistedVqeHardware>(JOB_KEY, {
          jobId: data.job_id,
          submittedAt: now(),
          data: { submission: data },
        });
        await pollHardwareJob(
          data.job_id,
          runId,
          runIdRef,
          data,
          ibmToken,
          setHwStatus,
          setHwResult,
          setPhase,
          setErrorMessage
        );
      } else {
        setSimResult(data);
        setPhase("done");
      }
    } catch (e) {
      if (runIdRef.current !== runId) return;
      setErrorMessage(e instanceof Error ? e.message : "Failed to run VQE");
      setPhase("error");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      {/* Controls */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
        <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
          Configure the simulation
        </h2>

        <div className="mt-5">
          <p className="text-sm text-zinc-300">Molecule</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-lg border border-cyan-400/60 bg-cyan-400/15 px-4 py-2 text-sm font-medium text-cyan-300">
              H2
            </span>
            {["LiH", "BeH2"].map((m) => (
              <span
                key={m}
                className="cursor-not-allowed rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-600"
                title="Coming soon"
              >
                {m} (soon)
              </span>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <p className="text-sm text-zinc-300">Backend</p>
          <div className="mt-2 flex flex-col gap-2">
            {BACKENDS.map((b) => (
              <button
                key={b.id}
                onClick={() => setBackend(b.id)}
                disabled={isBusy}
                className={`rounded-lg border px-4 py-2 text-left text-sm font-medium transition-colors disabled:opacity-40 ${
                  backend === b.id
                    ? "border-purple-400/60 bg-purple-400/15 text-purple-300"
                    : "border-white/10 text-zinc-400 hover:border-white/20"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          {isHardware && (
            <p className="mt-2 text-xs text-amber-400/80">
              Runs the optimizer on a simulator first (free), then evaluates
              once on real hardware — costs QPU minutes.
            </p>
          )}
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-zinc-300">Max iterations</p>
            <span className="font-mono text-sm text-zinc-400">
              {maxIterations}
            </span>
          </div>
          <input
            type="range"
            min={50}
            max={300}
            step={10}
            value={maxIterations}
            disabled={isBusy}
            onChange={(e) => setMaxIterations(Number(e.target.value))}
            className="mt-2 w-full accent-cyan-400 disabled:opacity-40"
          />
        </div>

        <button
          onClick={runVqe}
          disabled={isBusy}
          className="mt-8 w-full rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 py-3 text-sm font-semibold text-black shadow-[0_0_24px_rgba(56,189,248,0.35)] transition-transform hover:scale-[1.02] disabled:opacity-60 disabled:hover:scale-100"
        >
          {isBusy ? "Running VQE…" : "Run VQE"}
        </button>

        <AnimatePresence mode="wait">
          {isBusy && (
            <motion.p
              key={phase}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3 text-center text-xs text-zinc-500"
            >
              {phase === "optimizing" &&
                "Optimizing circuit parameters on simulator…"}
              {phase === "queued" &&
                (hwStatus?.queue_position !== undefined
                  ? `Queued — ${hwStatus.queue_position} job${hwStatus.queue_position === 1 ? "" : "s"} ahead of yours`
                  : "Queued on real hardware…")}
              {phase === "running" && "Evaluating optimal circuit on real hardware…"}
            </motion.p>
          )}
        </AnimatePresence>

        {phase === "error" && errorMessage && (
          <p className="mt-3 text-center text-xs text-red-400">{errorMessage}</p>
        )}

        <p className="mt-4 text-xs text-zinc-600">
          Simulator runs locally and is free. Hardware runs submit a real job
          to IBM and cost QPU minutes.
        </p>
      </div>

      {/* Results */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm">
        <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
          Results
        </h2>

        {!simResult && !hwSubmission && phase === "idle" && (
          <div className="flex h-64 items-center justify-center text-center text-sm text-zinc-600">
            Run VQE to see the ground-state energy for H2.
          </div>
        )}

        {isBusy && (
          <div className="flex h-64 flex-col items-center justify-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-400" />
            <p className="text-xs text-zinc-500">Converging on ground state…</p>
          </div>
        )}

        {phase === "error" && (
          <div className="flex h-64 items-center justify-center text-center text-sm text-red-400">
            {errorMessage}
          </div>
        )}

        {simResult && phase === "done" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Stat label="Backend" value={simResult.backend} mono truncate />
              <Stat label="Job ID" value="—" mono truncate />
              <Stat
                label="VQE energy"
                value={`${simResult.vqe_energy} Ha`}
                highlight
              />
              <Stat label="Exact energy" value={`${simResult.exact_energy} Ha`} />
              <Stat label="Error" value={`${simResult.error_mhartree} mHa`} />
              <Stat label="Iterations" value={String(simResult.iterations)} />
            </div>

            <div className="mt-6">
              <p className="text-[10px] text-zinc-500">Error vs. chemical accuracy</p>
              <AccuracyGauge errorMHa={simResult.error_mhartree} />
            </div>

            <p className="mt-4 text-xs text-zinc-500">{simResult.note}</p>
          </motion.div>
        )}

        {hwSubmission && hwResult && phase === "done" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Stat label="Backend" value={hwSubmission.backend} mono truncate />
              <Stat label="Job ID" value={hwResult.job_id} mono truncate />
              <Stat
                label="Hardware energy"
                value={`${hwEnergy?.toFixed(6)} Ha`}
                highlight
              />
              <Stat label="Exact energy" value={`${hwSubmission.exact_energy} Ha`} />
              <Stat
                label="Error"
                value={hwErrorMHartree !== null ? `${hwErrorMHartree.toFixed(3)} mHa` : "—"}
              />
              <Stat
                label="Std error"
                value={hwResult.std_error !== null ? hwResult.std_error.toFixed(6) : "—"}
              />
            </div>

            {hwErrorMHartree !== null && (
              <div className="mt-6">
                <p className="text-[10px] text-zinc-500">Error vs. chemical accuracy</p>
                <AccuracyGauge errorMHa={hwErrorMHartree} />
              </div>
            )}

            <p className="mt-4 text-xs text-zinc-500">
              Simulator predicted {hwSubmission.simulator_energy} Ha in{" "}
              {hwSubmission.simulator_iterations} iterations; real hardware measured{" "}
              {hwEnergy?.toFixed(6)} Ha for the same circuit.
            </p>
          </motion.div>
        )}

        {hwSubmission && !hwResult && (phase === "running" || phase === "queued") && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Stat label="Backend" value={hwSubmission.backend} mono truncate />
              <Stat label="Job ID" value={hwSubmission.job_id} mono truncate />
              <Stat
                label="Simulator energy"
                value={`${hwSubmission.simulator_energy} Ha`}
              />
              <Stat label="Exact energy" value={`${hwSubmission.exact_energy} Ha`} />
              <Stat label="Job status" value={hwStatus?.status ?? hwSubmission.status} />
              <Stat label="Sim. iterations" value={String(hwSubmission.simulator_iterations)} />
            </div>
            <p className="mt-4 text-xs text-zinc-500">{hwSubmission.note}</p>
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
  value: string;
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
