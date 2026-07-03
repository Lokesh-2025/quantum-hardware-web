export type Device = {
  name: string;
  num_qubits: number;
  pending_jobs: number;
  operational: boolean;
  status: "online" | "offline";
  avg_cx_error?: number;
  avg_readout_error?: number;
  avg_t1_us?: number;
  avg_t2_us?: number;
  combined_score?: number;
  rank?: number;
};

type CompareResponse = {
  sorted_by: string;
  note: string;
  devices: Device[];
};

// Module-level cache — survives client-side navigation between pages within
// the same tab (Next.js keeps the JS runtime alive across route changes),
// so visiting /compare first means /console doesn't pay the ~10-30s live
// IBM calibration fetch again. A hard reload still refetches, which is fine.
let cachedDevices: Device[] | null = null;

export function getCachedDevices(): Device[] | null {
  return cachedDevices;
}

// ibmToken, if provided, is forwarded so results reflect that account's
// accessible devices instead of the shared demo token's. Note: the cache
// above isn't keyed by which token fetched it — switching tokens won't
// invalidate a still-warm cache from before the switch (acceptable for now
// since this is just informational device data, not a security boundary).
export async function fetchDevices(ibmToken?: string | null): Promise<Device[]> {
  const res = await fetch("/api/compare-devices?sort_by=cx_error", {
    headers: ibmToken ? { "X-IBM-Token": ibmToken } : {},
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Failed to load devices");
  const compareData = data as CompareResponse;
  cachedDevices = compareData.devices;
  return compareData.devices;
}
