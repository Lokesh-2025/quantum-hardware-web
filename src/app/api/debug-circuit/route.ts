import { NextRequest, NextResponse } from "next/server";
import { callQuantumApi, quantumApiErrorResponse, forwardIbmToken } from "@/lib/quantumApi";

export async function POST(request: NextRequest) {
  const body = await request.json();
  try {
    const data = await callQuantumApi("/api/debug_circuit", {
      method: "POST",
      body: JSON.stringify(body),
      headers: forwardIbmToken(request),
    });
    return NextResponse.json(data);
  } catch (error) {
    return quantumApiErrorResponse(error);
  }
}
