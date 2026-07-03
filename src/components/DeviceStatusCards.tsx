"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { fetchDevices, getCachedDevices, type Device } from "@/lib/deviceCache";
import { useIbmToken } from "@/lib/IbmTokenContext";

function formatPct(v?: number) {
  return v != null ? `${(v * 100).toFixed(2)}%` : "—";
}

export default function DeviceStatusCards() {
  const { token: ibmToken } = useIbmToken();
  const [devices, setDevices] = useState<Device[] | null>(getCachedDevices());
  const [loading, setLoading] = useState(!getCachedDevices());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (getCachedDevices()) return;
    let cancelled = false;
    fetchDevices(ibmToken)
      .then((d) => {
        if (!cancelled) setDevices(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load devices");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Mount-only: skips entirely if another page already warmed the cache.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="relative mx-auto max-w-6xl px-6 pb-32">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6 }}
        className="mb-10 text-center"
      >
        <h2 className="text-2xl font-semibold text-white sm:text-3xl">
          Live device status
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Real IBM Quantum backends, pulled live. Pick one and submit a job.
        </p>
      </motion.div>

      {loading && (
        <p className="text-center text-sm text-zinc-500">
          Fetching live device data — this can take 10–30 seconds…
        </p>
      )}

      {error && !loading && (
        <p className="text-center text-sm text-red-400">{error}</p>
      )}

      {devices && !loading && !error && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {devices.map((device, i) => (
            <motion.div
              key={device.name}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              className="rounded-2xl border border-sky-400/20 bg-gradient-to-b from-sky-500/20 to-cyan-400/5 p-5 backdrop-blur-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  IBM
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      device.status === "online"
                        ? "bg-emerald-400 shadow-[0_0_10px_2px_rgba(52,211,153,0.8)]"
                        : "bg-red-400 shadow-[0_0_10px_2px_rgba(248,113,113,0.8)]"
                    }`}
                  />
                  <span
                    className={`text-xs font-medium ${
                      device.status === "online" ? "text-emerald-300" : "text-red-300"
                    }`}
                  >
                    {device.status === "online" ? "Online" : "Offline"}
                  </span>
                </span>
              </div>

              <h3 className="mt-3 font-mono text-lg font-semibold text-white">
                {device.name}
              </h3>

              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Qubits</dt>
                  <dd className="text-zinc-200">{device.num_qubits}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Pending jobs</dt>
                  <dd className="text-zinc-200">{device.pending_jobs}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">CX error</dt>
                  <dd className="text-zinc-200">{formatPct(device.avg_cx_error)}</dd>
                </div>
              </dl>
            </motion.div>
          ))}
        </div>
      )}
    </section>
  );
}
