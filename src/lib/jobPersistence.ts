// Survives a page refresh mid-poll: each console saves its in-flight job
// here on submit, and checks on mount whether one is still pending so it can
// resume polling instead of silently losing track of a real, running job.
const PREFIX = "qhw:job:";

export type PersistedJob<T> = {
  jobId: string;
  submittedAt: number;
  data: T;
};

export function saveJob<T>(key: string, job: PersistedJob<T>) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(job));
  } catch {
    // localStorage unavailable (private browsing, quota, etc.) — the console
    // still works for the current tab session, it just won't survive a refresh.
  }
}

export function loadJob<T>(key: string): PersistedJob<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as PersistedJob<T>) : null;
  } catch {
    return null;
  }
}

export function clearJob(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

// Date.now() is flagged as an impure call by this project's React Compiler
// lint rule when called directly inside component-scoped functions — see
// the Math.random() helpers in GroverConsole/VqeConsole for the same fix.
export function now(): number {
  return Date.now();
}
