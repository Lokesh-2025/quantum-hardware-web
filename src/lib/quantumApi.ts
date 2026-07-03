import { NextResponse } from "next/server";

const BASE_URL = process.env.QUANTUM_API_URL ?? "http://localhost:8000";

// Server-side only (this file never ships to the browser) — the same secret
// FastAPI checks via X-API-Key on its write endpoints (submit_job, grover,
// vqe). Sent on every request; read-only endpoints just ignore it.
const API_SECRET = process.env.API_SECRET;

export class QuantumApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Server-side only — calls the FastAPI wrapper in quantum-hardware-mcp.
// Field names are passed through as-is (snake_case) from server.py's JSON
// all the way to the frontend, so there's one less place a rename can drift.
export async function callQuantumApi<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(API_SECRET ? { "X-API-Key": API_SECRET } : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });
  } catch {
    throw new QuantumApiError(
      503,
      `Could not reach the quantum API at ${BASE_URL}. Is it running? (cd quantum-hardware-mcp && uvicorn api:app --port 8000)`
    );
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data
        ? String((data as { detail: unknown }).detail)
        : res.statusText;
    throw new QuantumApiError(res.status, detail);
  }
  return data as T;
}

// Reads the BYOK token the browser attached to its request (see
// IbmTokenContext) and forwards it as headers for callQuantumApi. Empty
// object when absent, so spreading it is always safe.
export function forwardIbmToken(request: Request): Record<string, string> {
  const token = request.headers.get("X-IBM-Token");
  return token ? { "X-IBM-Token": token } : {};
}

export function quantumApiErrorResponse(error: unknown) {
  if (error instanceof QuantumApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
}
