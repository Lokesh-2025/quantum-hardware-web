import { NextResponse } from "next/server";
import { callQuantumApi, quantumApiErrorResponse, forwardIbmToken } from "@/lib/quantumApi";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await params;
  try {
    const data = await callQuantumApi(`/api/jobs/${jobId}/results`, {
      headers: forwardIbmToken(request),
    });
    return NextResponse.json(data);
  } catch (error) {
    return quantumApiErrorResponse(error);
  }
}
